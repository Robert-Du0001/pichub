/** 图像调整参数，滑块值范围均为 -100~100 */
export interface AdjustParams {
  width: number;
  height: number;
  brightness: number;
  exposure: number;
  contrast: number;
  saturation: number;
  warmth: number;
  tint: number;
  clarity: number;
}

export function defaultAdjust(width: number, height: number): AdjustParams {
  return {
    width,
    height,
    brightness: 0,
    exposure: 0,
    contrast: 0,
    saturation: 0,
    warmth: 0,
    tint: 0,
    clarity: 0,
  };
}

/** 图片类型（models.PictureType）→ canvas 导出的 MIME */
export function mimeForType(type: number): string {
  switch (type) {
    case 1:
      return "image/jpeg";
    case 2:
      return "image/png";
    case 3:
      return "image/gif";
    case 4:
      return "image/webp";
    case 5:
      return "image/bmp";
    default:
      return "image/png";
  }
}

/** canvas.toBlob 实际能导出的格式：gif/bmp/svg 浏览器不支持 */
export function canExportType(type: number): boolean {
  return type === 1 || type === 2 || type === 4;
}

/** canvas 实际能导出的格式：gif/bmp 浏览器不支持，回退到 png */
export function exportMime(type: number): string {
  const mime = mimeForType(type);
  return mime === "image/gif" || mime === "image/bmp" ? "image/png" : mime;
}

/** JPEG 不支持透明：先铺白底再绘制，避免透明区域导出后变黑 */
export function flattenOnWhite(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, 0, 0);
  return out;
}

/** 导出 MIME 对应的扩展名（后端据此更新图片 type） */
export function extForMime(mime: string): string {
  switch (mime) {
    case "image/jpeg":
      return ".jpg";
    case "image/webp":
      return ".webp";
    default:
      return ".png";
  }
}

/** MIME → models.PictureType 数值 */
export function typeForMime(mime: string): number {
  switch (mime) {
    case "image/jpeg":
      return 1;
    case "image/png":
      return 2;
    case "image/webp":
      return 4;
    default:
      return 2;
  }
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** 是否有像素级调整（大小缩放不算） */
export function hasColorAdjust(p: AdjustParams): boolean {
  return !!(
    p.brightness ||
    p.exposure ||
    p.contrast ||
    p.saturation ||
    p.warmth ||
    p.tint ||
    p.clarity
  );
}

/**
 * 把调整应用到原图，返回渲染后的 canvas。
 * @param maxEdge >0 时限制预览最长边以保流畅；导出时传 0 用目标尺寸全分辨率
 */
export function renderAdjusted(
  img: HTMLImageElement,
  p: AdjustParams,
  maxEdge = 0,
): HTMLCanvasElement {
  let w = Math.max(1, Math.round(p.width || img.naturalWidth));
  let h = Math.max(1, Math.round(p.height || img.naturalHeight));

  if (maxEdge > 0 && Math.max(w, h) > maxEdge) {
    const scale = maxEdge / Math.max(w, h);
    w = Math.round(w * scale);
    h = Math.round(h * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);

  if (!hasColorAdjust(p)) return canvas;

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const brightnessAdd = p.brightness * 2.55;
  const exposureMul = Math.pow(2, p.exposure / 50);
  const contrastMul = (100 + p.contrast) / 100;
  const satMul = (100 + p.saturation) / 100;
  const warmthAdd = p.warmth * 0.6;
  const tintAdd = p.tint * 0.4;
  const clarityMix = p.clarity / 100;

  // 清晰度用原图做 unsharp mask，需要一份未处理副本
  const src = clarityMix !== 0 ? new Uint8ClampedArray(data) : null;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    // 曝光（乘性）+ 亮度（加性）
    r = r * exposureMul + brightnessAdd;
    g = g * exposureMul + brightnessAdd;
    b = b * exposureMul + brightnessAdd;

    // 对比度（围绕中灰 128）
    r = (r - 128) * contrastMul + 128;
    g = (g - 128) * contrastMul + 128;
    b = (b - 128) * contrastMul + 128;

    // 饱和度（向灰度混合）
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    r = gray + (r - gray) * satMul;
    g = gray + (g - gray) * satMul;
    b = gray + (b - gray) * satMul;

    // 暖度（暖：加红减蓝）/ 色调（洋红-绿轴）
    r += warmthAdd + tintAdd * 0.5;
    g -= tintAdd;
    b -= warmthAdd - tintAdd * 0.5;

    // 清晰度：与邻域均值的差做锐化
    if (src && clarityMix !== 0) {
      const px = (i / 4) % w;
      const py = Math.floor(i / 4 / w);
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const y = py + dy;
        if (y < 0 || y >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const x = px + dx;
          if (x < 0 || x >= w) continue;
          const ni = (y * w + x) * 4;
          sumR += src[ni];
          sumG += src[ni + 1];
          sumB += src[ni + 2];
          n++;
        }
      }
      r += (src[i] - sumR / n) * clarityMix * 2;
      g += (src[i + 1] - sumG / n) * clarityMix * 2;
      b += (src[i + 2] - sumB / n) * clarityMix * 2;
    }

    data[i] = clamp255(r);
    data[i + 1] = clamp255(g);
    data[i + 2] = clamp255(b);
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/** 旋转/镜像参数：rotateQuarter 为顺时针 90° 的次数，straighten 为 -45~45 度任意角度 */
export interface TransformParams {
  rotateQuarter: number;
  flipH: boolean;
  flipV: boolean;
  straighten: number;
}

export function defaultTransform(): TransformParams {
  return { rotateQuarter: 0, flipH: false, flipV: false, straighten: 0 };
}

export function hasTransform(t: TransformParams): boolean {
  return t.rotateQuarter % 4 !== 0 || t.flipH || t.flipV || t.straighten !== 0;
}

/**
 * 对 canvas 应用镜像、90° 整数旋转、任意角度拉直，返回新 canvas。
 * 顺序：90° 旋转 → 镜像 → 拉直；拉直时扩展画布以容纳旋转后的四角，不裁掉内容。
 */
export function transformCanvas(
  canvas: HTMLCanvasElement,
  t: TransformParams,
): HTMLCanvasElement {
  if (!hasTransform(t)) return canvas;
  const baseW = canvas.width;
  const baseH = canvas.height;
  const q = ((t.rotateQuarter % 4) + 4) % 4;
  // 90°/270° 后中间画布宽高互换
  const midW = q % 2 === 1 ? baseH : baseW;
  const midH = q % 2 === 1 ? baseW : baseH;
  const angle = (t.straighten * Math.PI) / 180;
  let outW = midW;
  let outH = midH;
  if (t.straighten !== 0) {
    const cos = Math.abs(Math.cos(angle));
    const sin = Math.abs(Math.sin(angle));
    outW = Math.round(midW * cos + midH * sin);
    outH = Math.round(midW * sin + midH * cos);
  }
  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext("2d")!;
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(angle);
  ctx.scale(t.flipH ? -1 : 1, t.flipV ? -1 : 1);
  ctx.rotate((q * Math.PI) / 2);
  ctx.drawImage(canvas, -baseW / 2, -baseH / 2);
  return out;
}

/** 归一化裁剪区域（0~1，相对图片宽高） */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 按归一化区域裁剪 canvas；全图时原样返回 */
export function cropCanvas(
  canvas: HTMLCanvasElement,
  rect: CropRect,
): HTMLCanvasElement {
  if (rect.x <= 0 && rect.y <= 0 && rect.w >= 1 && rect.h >= 1) return canvas;
  const sx = Math.min(
    canvas.width - 1,
    Math.max(0, Math.round(rect.x * canvas.width)),
  );
  const sy = Math.min(
    canvas.height - 1,
    Math.max(0, Math.round(rect.y * canvas.height)),
  );
  const sw = Math.max(
    1,
    Math.min(canvas.width - sx, Math.round(rect.w * canvas.width)),
  );
  const sh = Math.max(
    1,
    Math.min(canvas.height - sy, Math.round(rect.h * canvas.height)),
  );
  const out = document.createElement("canvas");
  out.width = sw;
  out.height = sh;
  out.getContext("2d")!.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

/** canvas → Blob（Promise 包装） */
export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("图片导出失败"))),
      mime,
      quality,
    );
  });
}
