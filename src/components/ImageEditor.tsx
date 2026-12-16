import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronRight,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  Image as ImageIcon,
  Loader2,
  Lock,
  Maximize2,
  Minus,
  Plus,
  LockOpen,
  Redo2,
  RotateCcw,
  RotateCw,
  RotateCcwSquare,
  Save,
  SlidersHorizontal,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { PictureIndexItem, UserShowResponseData } from "@/types/dto";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import {
  canExportType,
  canvasToBlob,
  cropCanvas,
  defaultAdjust,
  defaultTransform,
  exportMime,
  flattenOnWhite,
  extForMime,
  hasColorAdjust,
  hasTransform,
  renderAdjusted,
  transformCanvas,
  type AdjustParams,
  type CropRect,
  type TransformParams,
} from "@/lib/image-adjust";
import { checkUserFileACL } from "@/lib/trim";
import { getTypeName } from "@/lib/utils";

/** 编辑面板的三个功能区 */
type EditorTab = "adjust" | "crop" | "convert";
type SaveMode = "overwrite" | "copy";

const tabs: {
  key: EditorTab;
  label: string;
  icon: typeof SlidersHorizontal;
}[] = [
  { key: "adjust", label: "图像调整", icon: SlidersHorizontal },
  { key: "crop", label: "裁剪", icon: Crop },
  { key: "convert", label: "格式转换", icon: ArrowLeftRight },
];

/** 后端当前支持的全部图片格式（models.PictureType） */
const formats = [
  { type: 1, label: "JPG" },
  { type: 2, label: "PNG" },
  { type: 3, label: "GIF" },
  { type: 4, label: "WebP" },
  { type: 5, label: "BMP" },
  { type: 6, label: "SVG" },
];

/** 原图格式不可导出时，默认目标格式落到 PNG */
function defaultTargetType(type: number): number {
  return canExportType(type) ? type : 2;
}

/** 常用裁剪纵横比 */
const aspectRatios = [
  "自由形状",
  "原图",
  "方形",
  "9:16",
  "16:9",
  "4:5",
  "5:4",
  "3:4",
  "4:3",
  "2:3",
  "3:2",
  "5:7",
  "7:5",
  "1:2",
  "2:1",
];

interface ImageEditorProps {
  img: PictureIndexItem;
  onClose: () => void;
  /** 保存成功后回调（用于刷新查看器里的图片） */
  onSaved?: (saved?: { path?: string }) => void;
}

/** 图库外图片（id=0）的原始文件路径，从 file-by-path 的 file_url 中解析 */
function externalFilePath(img: PictureIndexItem): string | null {
  if (img.id !== 0) return null;
  const url = new URL(img.file_url, window.location.origin);
  if (!url.pathname.endsWith("/pictures/file-by-path")) return null;
  return url.searchParams.get("path");
}

/** 可撤销的编辑状态；视图缩放、面板折叠不进历史 */
interface EditState {
  adjust: AdjustParams;
  lockRatio: boolean;
  cropRect: CropRect;
  aspect: string;
  aspectRatio: number | null;
  transform: TransformParams;
  targetType: number;
}

type History = {
  past: EditState[];
  present: EditState;
  future: EditState[];
  /** 连续编辑（滑块拖动/裁剪框拖动）开始前的状态，commit 时入栈 */
  baseline: EditState | null;
};

type HistoryAction =
  | { type: "init"; state: EditState }
  | { type: "set"; patch: Partial<EditState> }
  | { type: "commit" }
  | { type: "apply"; patch: Partial<EditState> }
  | { type: "undo" }
  | { type: "redo" };

const HISTORY_LIMIT = 100;

function sameState(a: EditState, b: EditState) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * 历史栈：连续拖动用 set 只改 present，松手后 commit 记一条；
 * 离散操作（按钮、输入）直接用 apply 记一条。
 */
function historyReducer(h: History, action: HistoryAction): History {
  /** 把 before 压入 past，present 设为 after（离散操作 before 即当前 present） */
  const push = (before: EditState, after: EditState): History => ({
    past: [...h.past, before].slice(-HISTORY_LIMIT),
    present: after,
    future: [],
    baseline: null,
  });
  switch (action.type) {
    case "init":
      return { past: [], present: action.state, future: [], baseline: null };
    case "set":
      // 连续编辑：首次变化时记住编辑前状态，present 实时跟随
      return {
        ...h,
        baseline: h.baseline ?? h.present,
        present: { ...h.present, ...action.patch },
      };
    case "commit": {
      const before = h.baseline;
      if (!before) return h;
      if (sameState(before, h.present)) return { ...h, baseline: null };
      return push(before, h.present);
    }
    case "apply": {
      const present = { ...h.present, ...action.patch };
      return sameState(h.present, present) ? h : push(h.present, present);
    }
    case "undo": {
      if (!h.past.length) return h;
      return {
        past: h.past.slice(0, -1),
        present: h.past[h.past.length - 1],
        future: [h.present, ...h.future],
        baseline: null,
      };
    }
    case "redo": {
      if (!h.future.length) return h;
      const [next, ...rest] = h.future;
      return {
        past: [...h.past, h.present],
        present: next,
        future: rest,
        baseline: null,
      };
    }
  }
}

/** 可折叠的分组标题 */
function Section({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-border">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/60"
      >
        <span>{title}</span>
        <ChevronDown
          size={15}
          className={`text-muted-foreground transition-transform duration-200 ${open ? "" : "-rotate-90"}`}
        />
      </button>
      {/* grid-rows 0fr→1fr 实现高度动画，内容常驻 DOM 才能过渡 */}
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="space-y-4 px-4 pb-4 pt-1">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** 数字输入框：中间可手填，两侧有加减按钮 */
function NumberField({
  value,
  onChange,
  min = 0,
  max = 9999,
  step = 1,
  className,
  ariaLabel,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const commit = () => {
    const n = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(n)) onChange(clamp(n));
    setEditing(false);
  };
  const bump = (delta: number) => {
    const base =
      editing && draft.trim() !== "" && Number.isFinite(Number(draft))
        ? Number(draft)
        : value;
    const next = clamp(base + delta);
    onChange(next);
    setDraft(String(next));
  };
  const btnCls =
    "flex h-7 w-6 shrink-0 items-center justify-center border-border bg-muted text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";

  return (
    <div className={cn("flex items-center", className)}>
      <button
        type="button"
        title="减少"
        aria-label={`减少${ariaLabel ?? ""}`}
        onClick={() => bump(-step)}
        className={cn(btnCls, "rounded-l-md border")}
      >
        <Minus size={12} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={editing ? draft : String(value)}
        onFocus={() => {
          setDraft(String(value));
          setEditing(true);
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className="h-7 w-full min-w-0 rounded-none border-y border-border bg-background px-1 text-center text-xs tabular-nums text-foreground outline-none focus:border-primary"
      />
      <button
        type="button"
        title="增加"
        aria-label={`增加${ariaLabel ?? ""}`}
        onClick={() => bump(step)}
        className={cn(btnCls, "rounded-r-md border")}
      >
        <Plus size={12} />
      </button>
    </div>
  );
}

/** 带手填数值与加减按钮的滑块行 */
function SliderRow({
  label,
  value,
  onChange,
  onCommit,
  min = -100,
  max = 100,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  onCommit?: () => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        <span className="shrink-0 text-foreground">{label}</span>
        <NumberField
          value={value}
          onChange={(v) => {
            onChange(v);
            onCommit?.();
          }}
          min={min}
          max={max}
          step={step}
          ariaLabel={label}
          className="w-[104px]"
        />
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
        onValueCommitted={() => onCommit?.()}
      />
    </div>
  );
}

type CropHandle = "move" | "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const CROP_MIN = 0.03;

/**
 * 可拖动裁剪框。拖框内平移整体；拖角改两条边；拖边只改一条边。
 * aspectRatio 为像素宽高比（w/h），给定时拖动保持该比例。
 */
function CropBox({
  rect,
  onChange,
  onCommit,
  getBounds,
  aspectRatio,
  onUnlockAspect,
}: {
  rect: CropRect;
  onChange: (r: CropRect) => void;
  onCommit?: () => void;
  getBounds: () => DOMRect | null;
  aspectRatio?: number | null;
  onUnlockAspect?: () => void;
}) {
  const drag = useRef<{
    handle: CropHandle;
    startX: number;
    startY: number;
    rect: CropRect;
    bounds: DOMRect;
    locked: boolean;
  } | null>(null);

  const onPointerDown = (e: React.PointerEvent, handle: CropHandle) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const bounds = getBounds();
    if (!bounds) return;
    // 记录按下时是否锁定比例；平移（move）不改变比例，不受解锁影响
    drag.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      bounds,
      locked: handle !== "move" && !!aspectRatio,
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const { bounds } = d;
    if (!bounds.width || !bounds.height) return;
    const px = e.clientX - d.startX;
    const py = e.clientY - d.startY;
    // 锁定比例下真正拖动把手 → 解锁为自由形状，本次及后续按自由比例处理
    if (d.locked && (Math.abs(px) > 2 || Math.abs(py) > 2)) {
      d.locked = false;
      onUnlockAspect?.();
    }
    const dx = px / bounds.width;
    const dy = py / bounds.height;
    const s = d.rect;
    let left = s.x;
    let top = s.y;
    let finalW = s.w;
    let finalH = s.h;

    if (d.handle === "move") {
      left = Math.min(Math.max(s.x + dx, 0), 1 - s.w);
      top = Math.min(Math.max(s.y + dy, 0), 1 - s.h);
    } else {
      // 像素比例 → 归一化宽高比（归一化按图片宽高，需乘显示高/宽换算）
      // d.locked 为 true 表示尚未产生位移，仍按锁定比例预览
      const k =
        d.locked && aspectRatio
          ? aspectRatio * (bounds.height / bounds.width)
          : null;
      let right = s.x + s.w;
      let bottom = s.y + s.h;
      if (k) {
        if (d.handle.length === 2) {
          // 锁定比例拖角：以对角为锚点，取位移更大的方向定尺寸
          const anchorX = d.handle.includes("w") ? right : left;
          const anchorY = d.handle.includes("n") ? bottom : top;
          const wByX = d.handle.includes("w")
            ? anchorX - (left + dx)
            : left + dx - anchorX;
          const hByY = d.handle.includes("n")
            ? anchorY - (top + dy)
            : top + dy - anchorY;
          let w = Math.abs(wByX) > Math.abs(hByY) ? wByX : hByY * k;
          let h = w / k;
          if (w < CROP_MIN || h < CROP_MIN) {
            w = Math.max(CROP_MIN, CROP_MIN * k);
            h = w / k;
          }
          const maxW = d.handle.includes("w") ? anchorX : 1 - anchorX;
          const maxH = d.handle.includes("n") ? anchorY : 1 - anchorY;
          if (w > maxW) {
            w = maxW;
            h = w / k;
          }
          if (h > maxH) {
            h = maxH;
            w = h * k;
          }
          left = d.handle.includes("w") ? anchorX - w : anchorX;
          top = d.handle.includes("n") ? anchorY - h : anchorY;
          finalW = w;
          finalH = h;
        } else {
          // 锁定比例拖边：以中心为锚，改一维、另一维按比例
          const cx = left + s.w / 2;
          const cy = top + s.h / 2;
          const maxW = 2 * Math.min(cx, 1 - cx);
          const maxH = 2 * Math.min(cy, 1 - cy);
          let w: number;
          let h: number;
          if (d.handle === "e" || d.handle === "w") {
            w =
              d.handle === "e" ? (right + dx - cx) * 2 : (cx - (left + dx)) * 2;
            h = w / k;
          } else {
            h =
              d.handle === "s" ? (bottom + dy - cy) * 2 : (cy - (top + dy)) * 2;
            w = h * k;
          }
          if (w > maxW) {
            w = maxW;
            h = w / k;
          }
          if (h > maxH) {
            h = maxH;
            w = h * k;
          }
          if (w < CROP_MIN * 2) {
            w = CROP_MIN * 2;
            h = w / k;
          }
          if (h < CROP_MIN * 2) {
            h = CROP_MIN * 2;
            w = h * k;
          }
          left = cx - w / 2;
          top = cy - h / 2;
          finalW = w;
          finalH = h;
        }
      } else {
        // 自由比例：角改两条边，边只改一条
        if (d.handle.includes("w"))
          left = Math.min(Math.max(s.x + dx, 0), right - CROP_MIN);
        if (d.handle.includes("e"))
          right = Math.max(Math.min(right + dx, 1), left + CROP_MIN);
        if (d.handle.includes("n"))
          top = Math.min(Math.max(s.y + dy, 0), bottom - CROP_MIN);
        if (d.handle.includes("s"))
          bottom = Math.max(Math.min(bottom + dy, 1), top + CROP_MIN);
        finalW = right - left;
        finalH = bottom - top;
      }
    }
    onChange({ x: left, y: top, w: finalW, h: finalH });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (drag.current) onCommit?.();
    drag.current = null;
    const el = e.currentTarget as HTMLElement;
    if (el.hasPointerCapture(e.pointerId))
      el.releasePointerCapture(e.pointerId);
  };

  const boxStyle = {
    left: `${rect.x * 100}%`,
    top: `${rect.y * 100}%`,
    width: `${rect.w * 100}%`,
    height: `${rect.h * 100}%`,
  };

  const handles: { key: CropHandle; label: string; cls: string }[] = [
    {
      key: "nw",
      label: "左上角",
      cls: "left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize",
    },
    {
      key: "n",
      label: "上边",
      cls: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize",
    },
    {
      key: "ne",
      label: "右上角",
      cls: "right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize",
    },
    {
      key: "e",
      label: "右边",
      cls: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
    },
    {
      key: "se",
      label: "右下角",
      cls: "right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize",
    },
    {
      key: "s",
      label: "下边",
      cls: "left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-ns-resize",
    },
    {
      key: "sw",
      label: "左下角",
      cls: "left-0 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize",
    },
    {
      key: "w",
      label: "左边",
      cls: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize",
    },
  ];

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {/* 框外四处遮罩 */}
      <div
        className="absolute bg-black/45"
        style={{ left: 0, top: 0, width: "100%", height: `${rect.y * 100}%` }}
      />
      <div
        className="absolute bg-black/45"
        style={{
          left: 0,
          top: `${(rect.y + rect.h) * 100}%`,
          width: "100%",
          bottom: 0,
        }}
      />
      <div
        className="absolute bg-black/45"
        style={{
          left: 0,
          top: `${rect.y * 100}%`,
          width: `${rect.x * 100}%`,
          height: `${rect.h * 100}%`,
        }}
      />
      <div
        className="absolute bg-black/45"
        style={{
          left: `${(rect.x + rect.w) * 100}%`,
          top: `${rect.y * 100}%`,
          right: 0,
          height: `${rect.h * 100}%`,
        }}
      />

      {/* 裁剪边框 + 九宫格参考线；框内区域可整体拖动平移 */}
      <div
        className="pointer-events-auto absolute cursor-move border-2 border-white"
        style={boxStyle}
        onPointerDown={(e) => onPointerDown(e, "move")}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="pointer-events-none absolute left-1/3 top-0 h-full w-px bg-white/30" />
        <div className="pointer-events-none absolute left-2/3 top-0 h-full w-px bg-white/30" />
        <div className="pointer-events-none absolute left-0 top-1/3 h-px w-full bg-white/30" />
        <div className="pointer-events-none absolute left-0 top-2/3 h-px w-full bg-white/30" />
      </div>

      {/* 8 个拖动把手 */}
      <div className="absolute" style={boxStyle}>
        {handles.map(({ key, label, cls }) => {
          const isCorner = key.length === 2;
          const isHorizontal = key === "n" || key === "s";
          return (
            <div
              key={key}
              role="presentation"
              aria-label={label}
              title={label}
              onPointerDown={(e) => onPointerDown(e, key)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className={cn(
                "pointer-events-auto absolute touch-none bg-white shadow-sm",
                isCorner
                  ? "h-3.5 w-3.5 rounded-sm"
                  : isHorizontal
                    ? "h-1 w-7 rounded-full"
                    : "h-7 w-1 rounded-full",
                cls,
              )}
            />
          );
        })}
      </div>
    </div>
  );
}

export function ImageEditor({ img, onClose, onSaved }: ImageEditorProps) {
  const queryClient = useQueryClient();
  const tempPath = externalFilePath(img);
  const [tab, setTab] = useState<EditorTab>("adjust");
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [openSections, setOpenSections] = useState({
    size: true,
    light: true,
    color: true,
  });

  // 编辑状态统一进历史栈：撤销/恢复/还原都基于它
  const [history, dispatch] = useReducer(historyReducer, {
    past: [],
    present: {
      adjust: defaultAdjust(0, 0),
      lockRatio: true,
      cropRect: { x: 0, y: 0, w: 1, h: 1 },
      aspect: "自由形状",
      aspectRatio: null,
      transform: defaultTransform(),
      targetType: defaultTargetType(img.type),
    } satisfies EditState,
    future: [],
    baseline: null,
  });
  const s = history.present;
  const {
    adjust,
    transform,
    cropRect,
    aspect,
    aspectRatio,
    lockRatio,
    targetType,
  } = s;
  const set = (patch: Partial<EditState>) => dispatch({ type: "set", patch });
  const apply = (patch: Partial<EditState>) =>
    dispatch({ type: "apply", patch });
  const commit = () => dispatch({ type: "commit" });

  /** 滑块：拖动中只改 present，松手（onValueCommitted）记一条历史 */
  const sliderField = (key: keyof AdjustParams) => ({
    value: s.adjust[key],
    onChange: (v: number) => set({ adjust: { ...s.adjust, [key]: v } }),
    onCommit: commit,
  });

  // 保存弹框
  const [saveOpen, setSaveOpen] = useState(false);

  const sourceImageRef = useRef<HTMLImageElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasAreaRef = useRef<HTMLDivElement | null>(null);
  const blobUrlRef = useRef("");
  const [imageReady, setImageReady] = useState(false);
  const [loadError, setLoadError] = useState("");

  // 画布视图缩放 / 平移（只影响显示，不影响导出）
  const [viewZoom, setViewZoom] = useState(1);
  const [viewPan, setViewPan] = useState({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const panDrag = useRef<{
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  } | null>(null);

  const ZOOM_MIN = 0.25;
  const ZOOM_MAX = 8;
  const applyZoom = useCallback((raw: number, ax = 0, ay = 0) => {
    const z = zoomRef.current;
    const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, raw));
    const ratio = next / z;
    if (ratio === 1) return;
    const p = panRef.current;
    const np = { x: ax - (ax - p.x) * ratio, y: ay - (ay - p.y) * ratio };
    zoomRef.current = next;
    panRef.current = np;
    setViewZoom(next);
    setViewPan(np);
  }, []);
  const resetView = useCallback(() => {
    zoomRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    setViewZoom(1);
    setViewPan({ x: 0, y: 0 });
  }, []);

  // 滚轮缩放：以指针位置为锚点（画布中心为 transform 原点）
  useEffect(() => {
    const el = canvasAreaRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const ax = e.clientX - (rect.left + rect.width / 2);
      const ay = e.clientY - (rect.top + rect.height / 2);
      applyZoom(zoomRef.current * (e.deltaY < 0 ? 1.1 : 1 / 1.1), ax, ay);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyZoom]);

  // 加载原图（带认证头），供 canvas drawImage 使用
  useEffect(() => {
    let cancelled = false;

    fetch(img.file_url, {
      headers: {
        ...(import.meta.env.DEV ? { "X-Trim-Userid": "1000" } : {}),
      },
    })
      .then((res) => {
        if (!res.ok) throw new Error("图片加载失败");
        return res.blob();
      })
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;
        const image = new Image();
        image.onload = () => {
          if (cancelled) return;
          sourceImageRef.current = image;
          const loaded = {
            width: image.naturalWidth,
            height: image.naturalHeight,
          };
          setSize(loaded);
          dispatch({
            type: "init",
            state: {
              adjust: defaultAdjust(loaded.width, loaded.height),
              lockRatio: true,
              cropRect: { x: 0, y: 0, w: 1, h: 1 },
              aspect: "自由形状" as const,
              aspectRatio: null,
              transform: defaultTransform(),
              targetType: defaultTargetType(img.type),
            },
          });
          setImageReady(true);
        };
        image.onerror = () => {
          if (!cancelled) setLoadError("图片解码失败");
        };
        image.src = url;
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message || "图片加载失败");
      });

    return () => {
      cancelled = true;
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
  }, [img.file_url, img.type]);

  // 参数变化后重绘预览（限最长边 1200，防大图卡顿）
  useEffect(() => {
    if (!imageReady) return;
    const timer = setTimeout(() => {
      const image = sourceImageRef.current;
      const canvas = previewCanvasRef.current;
      if (!image || !canvas) return;
      const adjusted = renderAdjusted(image, adjust, 1200);
      const rendered = transformCanvas(adjusted, transform);
      canvas.width = rendered.width;
      canvas.height = rendered.height;
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.drawImage(rendered, 0, 0);
    }, 80);
    return () => clearTimeout(timer);
  }, [adjust, transform, imageReady]);

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  /** 还原到初始状态；这一步本身也会进历史，可撤销 */
  const resetAll = () => {
    if (!size) return;
    dispatch({
      type: "apply",
      patch: {
        adjust: defaultAdjust(size.width, size.height),
        lockRatio: true,
        transform: defaultTransform(),
        aspect: "自由形状",
        aspectRatio: null,
        cropRect: { x: 0, y: 0, w: 1, h: 1 },
        targetType: defaultTargetType(img.type),
      },
    });
    resetView();
  };

  const onWidthChange = (v: number) => {
    apply({
      adjust: {
        ...adjust,
        width: v,
        height:
          lockRatio && size && size.width > 0
            ? Math.round((v / size.width) * size.height)
            : adjust.height,
      },
    });
  };
  const onHeightChange = (v: number) => {
    apply({
      adjust: {
        ...adjust,
        height: v,
        width:
          lockRatio && size && size.height > 0
            ? Math.round((v / size.height) * size.width)
            : adjust.width,
      },
    });
  };

  /** 快捷裁剪：按像素宽高比把裁剪框设为画布内最大的居中矩形并锁定该比例 */
  const applyAspect = (ratio: string) => {
    let r: number | null;
    if (ratio === "自由形状") r = null;
    else if (ratio === "原图") {
      const cw = previewCanvasRef.current?.width || size?.width || 1;
      const ch = previewCanvasRef.current?.height || size?.height || 1;
      r = cw / ch;
    } else if (ratio === "方形") r = 1;
    else {
      const [a, b] = ratio.split(":").map(Number);
      r = a && b ? a / b : null;
    }
    if (r == null) {
      apply({ aspect: ratio, aspectRatio: null });
      return;
    }
    const cw = previewCanvasRef.current?.width || size?.width || 1;
    const ch = previewCanvasRef.current?.height || size?.height || 1;
    const k = (r * ch) / cw; // 归一化宽/高
    const w = Math.min(1, k);
    const h = Math.min(1, 1 / k);
    apply({
      aspect: ratio,
      aspectRatio: r,
      cropRect: { x: (1 - w) / 2, y: (1 - h) / 2, w, h },
    });
  };

  /** 拖动锁定比例的裁剪把手后，自动切换为自由形状 */
  const unlockAspect = () => {
    apply({ aspect: "自由形状", aspectRatio: null });
  };

  /** Ctrl/Cmd+Z 撤销，Ctrl/Cmd+Shift+Z 或 Ctrl+Y 重做 */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (key !== "z" && key !== "y")) return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) dispatch({ type: "redo" });
      else dispatch({ type: "undo" });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const saveMutation = useMutation({
    mutationFn: async (mode: SaveMode) => {
      const image = sourceImageRef.current;
      if (!image) throw new Error("图片尚未加载完成");
      const mime = exportMime(targetType);
      const adjusted = renderAdjusted(image, adjust, 0);
      const transformed = transformCanvas(adjusted, transform);
      const cropped = cropCanvas(transformed, cropRect);
      // JPG 无透明通道，铺白底避免透明区域变黑
      const output = mime === "image/jpeg" ? flattenOnWhite(cropped) : cropped;
      const blob = await canvasToBlob(output, mime);
      const formData = new FormData();
      formData.append("image", blob, `edited${extForMime(mime)}`);
      formData.append("mode", mode);
      formData.append("ext", extForMime(mime));
      let res;
      if (tempPath) {
        // 保存前通过飞牛前端 SDK 校验当前用户对文件的写权限
        let uid: number | undefined;
        try {
          uid = (await api.get<UserShowResponseData>("/user")).data.user_id;
        } catch {
          // 拿不到用户信息时不带 uid，交给宿主按当前登录用户判断
        }
        const acl = await checkUserFileACL(tempPath, uid);
        if (acl && acl.writable === false) {
          throw new Error("没有修改该文件的权限");
        }
        // 图库外的图片：保存到原文件所在目录，不写入图库
        formData.append("path", tempPath);
        res = await api.post<{ id: number; path: string }>(
          "/pictures/edit-by-path",
          formData,
        );
      } else {
        res = await api.post<{ id: number; path: string }>(
          `/pictures/${img.id}/edit`,
          formData,
        );
      }
      return { mode, path: res.data?.path };
    },
    onSuccess: ({ mode, path }) => {
      toast.add({
        type: "success",
        description: mode === "overwrite" ? "已覆盖原图" : "已保存为副本",
      });
      if (!tempPath) {
        queryClient.invalidateQueries({ queryKey: ["pictures"] });
        queryClient.invalidateQueries({ queryKey: ["folders"] });
      }
      setSaveOpen(false);
      onSaved?.(mode === "overwrite" ? { path } : undefined);
      onClose();
    },
    onError: (err: Error) => {
      toast.add({ type: "error", description: err.message, priority: "high" });
    },
  });

  return (
    <div className="fixed inset-0 z-60 flex flex-col bg-background">
      {/* 顶部工具栏 */}
      <div className="flex h-12 shrink-0 items-center border-b border-border bg-background/80 px-3 backdrop-blur-md">
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon-sm"
            title="还原全部调整"
            onClick={resetAll}
            disabled={!imageReady}
            className="text-foreground"
          >
            <RotateCcwSquare size={16} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="撤销（Ctrl+Z）"
            onClick={() => dispatch({ type: "undo" })}
            disabled={!imageReady || history.past.length === 0}
          >
            <Undo2 size={16} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="恢复（Ctrl+Shift+Z）"
            onClick={() => dispatch({ type: "redo" })}
            disabled={!imageReady || history.future.length === 0}
          >
            <Redo2 size={16} />
          </Button>
        </div>

        <span className="pointer-events-none absolute left-1/2 max-w-[40%] -translate-x-1/2 truncate text-sm font-medium text-foreground">
          {img.title}
        </span>

        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="default"
            size="sm"
            title="保存编辑"
            onClick={() => setSaveOpen(true)}
            disabled={!imageReady}
          >
            <Save size={15} />
            保存
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            title="退出编辑"
            onClick={onClose}
            className="text-foreground"
          >
            <X size={18} />
          </Button>
        </div>
      </div>

      {/* 中间：画布 + 右侧面板 */}
      <div className="flex min-h-0 flex-1">
        {/* 画布 */}
        <div
          ref={canvasAreaRef}
          className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-muted/30 p-8"
          onPointerDown={(e) => {
            if (e.button !== 0 || viewZoom <= 1) return;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            panDrag.current = {
              startX: e.clientX,
              startY: e.clientY,
              panX: panRef.current.x,
              panY: panRef.current.y,
            };
          }}
          onPointerMove={(e) => {
            const d = panDrag.current;
            if (!d) return;
            const np = {
              x: d.panX + (e.clientX - d.startX),
              y: d.panY + (e.clientY - d.startY),
            };
            panRef.current = np;
            setViewPan(np);
          }}
          onPointerUp={() => {
            panDrag.current = null;
          }}
          onPointerCancel={() => {
            panDrag.current = null;
          }}
        >
          {!imageReady && !loadError && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 size={18} className="animate-spin" />
              图片加载中…
            </div>
          )}
          {loadError && (
            <div className="text-sm text-destructive">{loadError}</div>
          )}
          <div
            ref={canvasWrapRef}
            className="relative max-h-full max-w-full"
            style={{
              transform: `translate(${viewPan.x}px, ${viewPan.y}px) scale(${viewZoom})`,
              transformOrigin: "center center",
            }}
          >
            <canvas
              ref={previewCanvasRef}
              className={`max-h-[70vh] max-w-full object-contain shadow-lg ${imageReady ? "" : "hidden"}`}
            />
            {imageReady && tab === "crop" && (
              <CropBox
                rect={cropRect}
                onChange={(r) => set({ cropRect: r })}
                onCommit={commit}
                aspectRatio={aspectRatio}
                onUnlockAspect={unlockAspect}
                getBounds={() =>
                  canvasWrapRef.current?.getBoundingClientRect() ?? null
                }
              />
            )}
          </div>

          {/* 视图缩放控件 */}
          <div
            className="absolute bottom-4 right-4 z-20 flex items-center gap-0.5 rounded-lg border border-border bg-background/90 p-1 shadow-md backdrop-blur"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <Button
              variant="ghost"
              size="icon-sm"
              title="缩小"
              onClick={() => applyZoom(zoomRef.current / 1.25)}
            >
              <ZoomOut size={15} />
            </Button>
            <button
              type="button"
              title="点击恢复 100%"
              onClick={resetView}
              className="min-w-12 rounded px-1 text-xs tabular-nums text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              {Math.round(viewZoom * 100)}%
            </button>
            <Button
              variant="ghost"
              size="icon-sm"
              title="放大"
              onClick={() => applyZoom(zoomRef.current * 1.25)}
            >
              <ZoomIn size={15} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              title="适应窗口"
              onClick={resetView}
            >
              <Maximize2 size={14} />
            </Button>
          </div>
        </div>

        {/* 右侧编辑面板 */}
        <aside className="flex w-72 shrink-0 flex-col border-l border-border bg-card">
          {/* tab 栏 */}
          <div className="grid shrink-0 grid-cols-3 border-b border-border">
            {tabs.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`flex flex-col items-center gap-1 border-b-2 py-3 text-xs transition-colors ${
                  tab === key
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </div>

          {/* 面板内容 */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {/* 图像调整 */}
            {tab === "adjust" && (
              <div>
                <Section
                  title="大小"
                  open={openSections.size}
                  onToggle={() => toggleSection("size")}
                >
                  <div className="flex items-end gap-2">
                    <label className="min-w-0 flex-1">
                      <span className="mb-1 block text-xs text-muted-foreground">
                        宽度
                      </span>
                      <NumberField
                        value={adjust.width}
                        onChange={onWidthChange}
                        min={1}
                        max={99999}
                        ariaLabel="宽度"
                      />
                    </label>
                    <button
                      type="button"
                      title={
                        lockRatio
                          ? "已锁定纵横比，点击解锁"
                          : "未锁定纵横比，点击锁定"
                      }
                      onClick={() => apply({ lockRatio: !lockRatio })}
                      className={`mb-0.5 rounded p-1.5 transition-colors ${
                        lockRatio
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-accent"
                      }`}
                    >
                      {lockRatio ? <Lock size={15} /> : <LockOpen size={15} />}
                    </button>
                    <label className="min-w-0 flex-1">
                      <span className="mb-1 block text-xs text-muted-foreground">
                        高度
                      </span>
                      <NumberField
                        value={adjust.height}
                        onChange={onHeightChange}
                        min={1}
                        max={99999}
                        ariaLabel="高度"
                      />
                    </label>
                  </div>
                  {size && (
                    <p className="text-xs text-muted-foreground">
                      原始尺寸 {size.width} × {size.height}
                    </p>
                  )}
                </Section>

                <Section
                  title="色彩"
                  open={openSections.light}
                  onToggle={() => toggleSection("light")}
                >
                  <SliderRow label="亮度" {...sliderField("brightness")} />
                  <SliderRow label="曝光" {...sliderField("exposure")} />
                  <SliderRow label="对比度" {...sliderField("contrast")} />
                </Section>

                <Section
                  title="颜色"
                  open={openSections.color}
                  onToggle={() => toggleSection("color")}
                >
                  <SliderRow label="饱和度" {...sliderField("saturation")} />
                  <SliderRow label="暖度" {...sliderField("warmth")} />
                  <SliderRow label="色调" {...sliderField("tint")} />
                  <SliderRow label="清晰度" {...sliderField("clarity")} />
                </Section>
              </div>
            )}

            {/* 裁剪 */}
            {tab === "crop" && (
              <div>
                <div className="border-b border-border px-4 py-4">
                  <p className="mb-3 text-sm font-medium text-foreground">
                    旋转角度
                  </p>
                  <div className="mb-4">
                    <SliderRow
                      label="自由旋转"
                      value={transform.straighten}
                      onChange={(v) =>
                        set({ transform: { ...transform, straighten: v } })
                      }
                      onCommit={commit}
                      min={-45}
                      max={45}
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <Button
                      variant="secondary"
                      size="icon"
                      title="向左旋转 90°"
                      onClick={() =>
                        apply({
                          transform: {
                            ...transform,
                            rotateQuarter: transform.rotateQuarter - 1,
                          },
                        })
                      }
                    >
                      <RotateCcw size={17} />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      title="向右旋转 90°"
                      onClick={() =>
                        apply({
                          transform: {
                            ...transform,
                            rotateQuarter: transform.rotateQuarter + 1,
                          },
                        })
                      }
                    >
                      <RotateCw size={17} />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      title="水平镜像（左右翻转）"
                      onClick={() =>
                        apply({
                          transform: { ...transform, flipH: !transform.flipH },
                        })
                      }
                    >
                      <FlipVertical2 size={17} />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      title="垂直镜像（上下翻转）"
                      onClick={() =>
                        apply({
                          transform: { ...transform, flipV: !transform.flipV },
                        })
                      }
                    >
                      <FlipHorizontal2 size={17} />
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    任意角度旋转可用上方"自由旋转"调整角度
                  </p>
                </div>

                <div className="px-4 py-4">
                  <p className="mb-3 text-sm font-medium text-foreground">
                    快捷裁剪
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {aspectRatios.map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => applyAspect(ratio)}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border py-2.5 text-[11px] transition-colors ${
                          aspect === ratio
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                        }`}
                      >
                        <RatioMark ratio={ratio} active={aspect === ratio} />
                        <span className="truncate px-1">{ratio}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 格式转换 */}
            {tab === "convert" && (
              <div>
                <div className="border-b border-border px-4 py-4">
                  <p className="mb-2 text-xs text-muted-foreground">当前格式</p>
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground">
                    <ImageIcon size={16} className="text-muted-foreground" />
                    {getTypeName(img.type)}
                  </div>
                </div>

                <div className="px-4 py-4">
                  <p className="mb-3 text-sm font-medium text-foreground">
                    转换为
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {formats.map((f) => {
                      const disabled = !canExportType(f.type);
                      return (
                        <button
                          key={f.type}
                          type="button"
                          disabled={disabled}
                          title={
                            disabled
                              ? "浏览器不支持导出该格式，会被保存为 PNG"
                              : undefined
                          }
                          onClick={() => apply({ targetType: f.type })}
                          className={`rounded-lg border py-2.5 text-sm transition-colors ${
                            disabled
                              ? "cursor-not-allowed border-border text-muted-foreground/50"
                              : targetType === f.type
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border text-foreground hover:bg-accent"
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    浏览器仅支持导出 JPG / PNG /
                    WebP；选择目标格式后点顶部"保存"应用。
                  </p>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* 底部状态栏 */}
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-border bg-background/80 px-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-3">
          <span>{getTypeName(img.type)}</span>
          {size && (
            <span className="tabular-nums">
              {size.width} × {size.height}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span>
            {hasColorAdjust(adjust) ||
            adjust.width !== size?.width ||
            hasTransform(transform) ||
            cropRect.x !== 0 ||
            cropRect.y !== 0 ||
            cropRect.w !== 1 ||
            cropRect.h !== 1 ||
            targetType !== defaultTargetType(img.type)
              ? "已调整"
              : "未调整"}
          </span>
          <ChevronRight size={12} />
        </div>
      </div>

      {/* 保存方式弹框 */}
      {saveOpen && (
        <div
          className="absolute inset-0 z-70 flex items-center justify-center bg-black/50"
          onClick={() => !saveMutation.isPending && setSaveOpen(false)}
        >
          <div
            className="w-80 rounded-xl border border-border bg-card p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-foreground">
              保存编辑后的图片
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">请选择保存方式</p>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate("overwrite")}
                className="flex w-full items-start gap-3 rounded-lg border border-border p-3 text-left transition-colors hover:border-primary hover:bg-accent/50 disabled:opacity-60"
              >
                <RotateCcwSquare
                  size={18}
                  className="mt-0.5 shrink-0 text-primary"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    覆盖原图
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {tempPath
                      ? "直接替换当前文件，不写入图库"
                      : "直接替换当前图片，保留标题、目录和标签"}
                  </span>
                </span>
              </button>

              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate("copy")}
                className="flex w-full items-start gap-3 rounded-lg border border-border p-3 text-left transition-colors hover:border-primary hover:bg-accent/50 disabled:opacity-60"
              >
                <Check size={18} className="mt-0.5 shrink-0 text-primary" />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    保存为副本
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {tempPath
                      ? "与原图保存在同一个目录，不写入图库"
                      : "与原图保存在同一个目录，生成一条新记录"}
                  </span>
                </span>
              </button>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={saveMutation.isPending}
                onClick={() => setSaveOpen(false)}
              >
                取消
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** 纵横比的小示意标记 */
function RatioMark({ ratio, active }: { ratio: string; active: boolean }) {
  const border = active ? "border-primary" : "border-muted-foreground/70";
  const box = (w: number, h: number) => (
    <span
      className={`block rounded-[2px] border ${border}`}
      style={{ width: w, height: h }}
    />
  );

  switch (ratio) {
    case "自由形状":
      return (
        <span
          className={`block h-3.5 w-5 rounded-[2px] border border-dashed ${border}`}
        />
      );
    case "原图":
      return box(18, 14);
    case "方形":
      return box(14, 14);
    default: {
      const [w, h] = ratio.split(":").map(Number);
      if (!w || !h) return box(14, 14);
      const scale = 16 / Math.max(w, h);
      return box(Math.round(w * scale), Math.round(h * scale));
    }
  }
}
