import { cn } from "cn";
import {
  ChevronLeft,
  ChevronRight,
  Info,
  Pencil,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PictureIndexItem } from "@/types/dto";
import { AuthImage } from "@/components/auth/AuthImage";
import { ImageEditor } from "@/components/ImageEditor";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatSize, getTypeName } from "@/lib/utils";

const zoomMax = 500;
const zoomMin = 10;
const zoomStep = 10;

function clampZoom(value: number) {
  return Math.min(zoomMax, Math.max(zoomMin, value));
}

/** 两指之间的距离，用于捏合缩放 */
function pointerDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * 图片查看组件
 * @param img 要查看的图片
 * @param index 当前图片在列表中的序号（0 起）
 * @param total 列表图片总数
 * @param onNavigate 切到指定序号的图片
 * @param onClose 退出组件
 * @param showClose 是否显示右上角关闭按钮（默认显示）
 * @param onExit 独立预览模式：按 Esc 退出（如关闭应用）
 */
export function ImageView({
  img,
  index,
  total,
  onNavigate,
  onClose,
  showClose = true,
  onExit,
}: {
  img: PictureIndexItem;
  index: number;
  total: number;
  onNavigate: (index: number) => void;
  onClose: () => void;
  showClose?: boolean;
  onExit?: () => void;
}) {
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  // 放大后拖动产生的位移，单位是屏幕像素（translate 写在 scale 之前）
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [canDrag, setCanDrag] = useState(false);
  const [editing, setEditing] = useState(false);
  // 编辑保存后递增，用于给图片地址加版本参数强制重新加载
  const [reloadKey, setReloadKey] = useState(0);
  // 图库外图片覆盖保存后路径可能变化（如格式转换改了扩展名），记住最新路径
  const [savedPath, setSavedPath] = useState<{
    fromUrl: string;
    path: string;
  } | null>(null);
  const savedFilePath =
    img.id === 0 && savedPath?.fromUrl === img.file_url ? savedPath.path : null;
  const displayImg = savedFilePath
    ? {
        ...img,
        file_url: `/app/pichub/api/pictures/file-by-path?path=${encodeURIComponent(savedFilePath)}`,
      }
    : img;
  // 原始像素尺寸只能从浏览器加载后的 naturalWidth/Height 拿（后端不存宽高）
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const stageRef = useRef<HTMLDivElement>(null);
  // 当前按在屏幕上的指针（触摸 / 鼠标），双指时用于捏合缩放
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    maxX: number;
    maxY: number;
  } | null>(null);

  useEffect(() => {
    if (img) {
      setZoom(100);
      setRotation(0);
      setSize(null);
      setOffset({ x: 0, y: 0 });
      setEditing(false);
    }
  }, [img]);

  const zoomBy = useCallback((delta: number) => {
    setZoom((prev) => clampZoom(prev + delta));
  }, []);

  // 左右方向键切换上一张/下一张（编辑中不响应，免得干扰输入和滑块）
  useEffect(() => {
    if (editing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [data-slot="slider-thumb"]',
        )
      )
        return;
      e.preventDefault();
      if (e.key === "ArrowLeft" && index > 0) onNavigate(index - 1);
      if (e.key === "ArrowRight" && index < total - 1) onNavigate(index + 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editing, index, total, onNavigate]);

  // 独立预览模式：按 Esc 退出（正在编辑图片时不触发，避免误关）
  useEffect(() => {
    if (!onExit) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || editing) return;
      e.preventDefault();
      onExit();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editing, onExit]);

  // 可拖动范围 = 图片超出可视区域的部分。图片通过 object-contain 布局在容器内，
  // offsetWidth/Height 是不含 transform 的布局尺寸，再乘缩放倍数就是渲染尺寸。
  const getMaxOffset = useCallback((nextZoom: number, nextRotation: number) => {
    const stage = stageRef.current;
    const image = stage?.querySelector("img");
    if (!stage || !image) return { maxX: 0, maxY: 0 };

    const style = getComputedStyle(stage);
    const availWidth =
      stage.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight);
    const availHeight =
      stage.clientHeight -
      parseFloat(style.paddingTop) -
      parseFloat(style.paddingBottom);

    // 旋转 90° / 270° 时视觉宽高互换
    const swapped = Math.abs(nextRotation % 180) === 90;
    const renderWidth =
      (swapped ? image.offsetHeight : image.offsetWidth) * (nextZoom / 100);
    const renderHeight =
      (swapped ? image.offsetWidth : image.offsetHeight) * (nextZoom / 100);

    return {
      maxX: Math.max(0, (renderWidth - availWidth) / 2),
      maxY: Math.max(0, (renderHeight - availHeight) / 2),
    };
  }, []);

  // 缩放、旋转、图片尺寸或窗口变化后，把位移收回新边界内，避免图片停在可视区外
  const syncDragBounds = useCallback(() => {
    const { maxX, maxY } = getMaxOffset(zoom, rotation);
    setCanDrag(maxX > 0 || maxY > 0);
    setOffset((prev) => {
      const x = Math.min(maxX, Math.max(-maxX, prev.x));
      const y = Math.min(maxY, Math.max(-maxY, prev.y));
      return x === prev.x && y === prev.y ? prev : { x, y };
    });
  }, [getMaxOffset, rotation, zoom]);

  useEffect(() => {
    syncDragBounds();
  }, [syncDragBounds, size]);

  useEffect(() => {
    window.addEventListener("resize", syncDragBounds);
    return () => window.removeEventListener("resize", syncDragBounds);
  }, [syncDragBounds]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    // 鼠标只响应左键；触摸没有 button 概念
    if (event.pointerType === "mouse" && event.button !== 0) return;

    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    event.currentTarget.setPointerCapture(event.pointerId);

    // 第二根手指落下：进入双指捏合缩放，取消单指拖动
    if (pointersRef.current.size === 2) {
      const [first, second] = [...pointersRef.current.values()];
      pinchRef.current = {
        distance: pointerDistance(first, second),
        zoom,
      };
      dragRef.current = null;
      setDragging(false);
      return;
    }
    if (pointersRef.current.size > 2) return;

    const { maxX, maxY } = getMaxOffset(zoom, rotation);
    if (maxX === 0 && maxY === 0) return;

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
      maxX,
      maxY,
    };
    setDragging(true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });
    }

    // 双指捏合：按两指距离的变化比例缩放
    const pinch = pinchRef.current;
    if (pinch && pointersRef.current.size >= 2) {
      const [first, second] = [...pointersRef.current.values()];
      if (pinch.distance > 0) {
        const ratio = pointerDistance(first, second) / pinch.distance;
        setZoom(clampZoom(Math.round(pinch.zoom * ratio)));
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const x = drag.originX + event.clientX - drag.startX;
    const y = drag.originY + event.clientY - drag.startY;
    setOffset({
      x: Math.min(drag.maxX, Math.max(-drag.maxX, x)),
      y: Math.min(drag.maxY, Math.max(-drag.maxY, y)),
    });
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    // 少于两指就结束捏合；剩下的一指需要重新按下才能继续拖动，避免位置突跳
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      dragRef.current = null;
      setDragging(false);
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  // 滚轮缩放：React 的 onWheel 走的是 passive 监听，preventDefault 会被忽略
  // （顺带也挡不住 Ctrl+滚轮的浏览器缩放），所以这里挂原生非 passive 监听
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(event.deltaY > 0 ? -zoomStep : zoomStep);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  // naturalWidth 为 0 说明图片没有固有尺寸（部分 SVG），不要显示成 "0 × 0"
  const dimensions = !size
    ? "读取中…"
    : size.width > 0
      ? `${size.width} × ${size.height}`
      : "未知";

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-background/95"
      onClick={(e) => e.stopPropagation()}
    >
      {/* 顶部工具栏 */}
      <div className="flex h-14 shrink-0 items-center border-b border-border bg-background/60 px-4 backdrop-blur-md">
        {/* 左侧操作 */}
        <div className="flex items-center gap-1">
          {/* 编辑图片 */}
          <Button
            variant="ghost"
            size="icon"
            title="编辑图片"
            onClick={() => setEditing(true)}
            className="text-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <Pencil size={18} />
          </Button>

          {/* 旋转图像 */}
          <Button
            variant="ghost"
            size="icon"
            className="text-foreground hover:bg-accent hover:text-accent-foreground"
            onClick={() => {
              setRotation((prev) => (prev + 90) % 360);
            }}
          >
            <RotateCw size={18} />
          </Button>
        </div>

        {/* 右侧关闭 */}
        {showClose && (
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto text-foreground hover:bg-accent hover:text-accent-foreground"
            onClick={() => onClose()}
          >
            <X size={20} />
          </Button>
        )}
      </div>

      {/* 中间图片区域 */}
      <div
        ref={stageRef}
        className={cn(
          "flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden p-4 select-none",
          canDrag && (dragging ? "cursor-grabbing" : "cursor-grab"),
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <AuthImage
          src={
            reloadKey > 0
              ? `${displayImg.file_url}${displayImg.file_url.includes("?") ? "&" : "?"}v=${reloadKey}`
              : displayImg.file_url
          }
          alt={img.title}
          draggable={false}
          className="max-h-full max-w-full object-contain"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom / 100}) rotate(${rotation}deg)`,
          }}
          onLoad={(e) => {
            const el = e.currentTarget;
            setSize({ width: el.naturalWidth, height: el.naturalHeight });
          }}
        />
      </div>

      {/* 底部工具栏 */}
      <div className="relative flex h-16 shrink-0 items-center border-t border-border bg-background/60 px-4 backdrop-blur-md">
        {/* 中间：上一张 / 下一张 */}
        {total > 1 && (
          <div className="absolute top-1/2 left-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    title="上一张（←）"
                    aria-label="上一张"
                    disabled={index <= 0}
                    onClick={() => onNavigate(index - 1)}
                    className="text-foreground hover:bg-accent hover:text-accent-foreground"
                  />
                }
              >
                <ChevronLeft size={18} />
              </TooltipTrigger>
              <TooltipContent>上一张</TooltipContent>
            </Tooltip>
            <span className="mx-1 shrink-0 text-xs tabular-nums text-muted-foreground">
              {index + 1} / {total}
            </span>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    title="下一张（→）"
                    aria-label="下一张"
                    disabled={index >= total - 1}
                    onClick={() => onNavigate(index + 1)}
                    className="text-foreground hover:bg-accent hover:text-accent-foreground"
                  />
                }
              >
                <ChevronRight size={18} />
              </TooltipTrigger>
              <TooltipContent>下一张</TooltipContent>
            </Tooltip>
          </div>
        )}

        {/* 左侧：图片信息 */}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label="图片信息"
                className="shrink-0 text-foreground hover:bg-accent hover:text-accent-foreground"
              />
            }
          >
            <Info size={17} />
          </TooltipTrigger>
          <TooltipContent className="w-56 p-0">
            <div className="space-y-2 px-3 py-2.5">
              <p className="truncate text-sm font-medium text-foreground">
                {img.title}
              </p>
              <dl className="grid grid-cols-[2.75rem_1fr] gap-x-2 gap-y-1 text-[11px]">
                <dt className="text-muted-foreground">尺寸</dt>
                <dd className="tabular-nums">{dimensions}</dd>

                <dt className="text-muted-foreground">大小</dt>
                <dd className="tabular-nums">{formatSize(img.size)}</dd>

                <dt className="text-muted-foreground">格式</dt>
                <dd>{getTypeName(img.type)}</dd>

                <dt className="text-muted-foreground">日期</dt>
                <dd className="tabular-nums">{img.date}</dd>

                {img.tags.length > 0 && (
                  <>
                    <dt className="text-muted-foreground">标签</dt>
                    <dd className="flex flex-wrap gap-1">
                      {img.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-secondary px-1.5 py-0.5 text-secondary-foreground"
                        >
                          {tag}
                        </span>
                      ))}
                    </dd>
                  </>
                )}
              </dl>
            </div>
          </TooltipContent>
        </Tooltip>

        {/* 右侧：缩放 */}
        <div className="ml-auto flex w-full max-w-70 min-w-0 items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 text-muted-foreground hover:bg-accent hover:text-foreground"
            onClick={() => zoomBy(-20)}
          >
            <ZoomOut size={17} />
          </Button>

          {/* 受控：滚轮缩放时滑块要跟着动 */}
          <Slider
            value={[zoom]}
            min={zoomMin}
            max={zoomMax}
            step={1}
            className="min-w-0 flex-1"
            onValueChange={(value) => {
              setZoom(clampZoom(Array.isArray(value) ? value[0] : value));
            }}
          />

          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 text-muted-foreground hover:bg-accent hover:text-foreground"
            onClick={() => zoomBy(20)}
          >
            <ZoomIn size={17} />
          </Button>

          <span className="w-12 shrink-0 text-right text-sm text-muted-foreground">
            {zoom}%
          </span>
        </div>
      </div>

      {editing && (
        <ImageEditor
          img={displayImg}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            if (saved?.path && img.id === 0) {
              setSavedPath({ fromUrl: img.file_url, path: saved.path });
            }
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
