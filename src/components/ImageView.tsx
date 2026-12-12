import { Info, RotateCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PictureIndexItem } from "@/types/dto";
import { AuthImage } from "@/components/auth/AuthImage";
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

/**
 * 图片查看组件
 * @param img 要查看的图片
 * @param onClose 退出组件
 */
export function ImageView({
  img,
  onClose,
}: {
  img: PictureIndexItem;
  onClose: () => void;
}) {
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  // 原始像素尺寸只能从浏览器加载后的 naturalWidth/Height 拿（后端不存宽高）
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (img) {
      setZoom(100);
      setRotation(0);
      setSize(null);
    }
  }, [img]);

  const zoomBy = useCallback((delta: number) => {
    setZoom((prev) => clampZoom(prev + delta));
  }, []);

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
          {/* 编辑功能本版本不做，先留着位置
          <Button
            variant="ghost"
            size="icon"
            className="text-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <Pencil size={18} />
          </Button>
          */}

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
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto text-foreground hover:bg-accent hover:text-accent-foreground"
          onClick={() => onClose()}
        >
          <X size={20} />
        </Button>
      </div>

      {/* 中间图片区域 */}
      <div
        ref={stageRef}
        className="min-h-0 flex-1 flex items-center justify-center overflow-hidden p-4"
      >
        <AuthImage
          src={img.file_url}
          alt={img.title}
          className="max-w-full max-h-full object-contain"
          style={{
            transform: `scale(${zoom / 100}) rotate(${rotation}deg)`,
          }}
          onLoad={(e) => {
            const el = e.currentTarget;
            setSize({ width: el.naturalWidth, height: el.naturalHeight });
          }}
        />
      </div>

      {/* 底部工具栏 */}
      <div className="flex h-16 shrink-0 items-center border-t border-border bg-background/60 px-4 backdrop-blur-md">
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
    </div>
  );
}
