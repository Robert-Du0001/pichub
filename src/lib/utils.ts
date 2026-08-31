import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  const kb = bytes / 1024;
  if (kb < 1024) return kb.toFixed(1) + " KB";
  const mb = kb / 1024;
  return mb.toFixed(1) + " MB";
}

/** 是否为移动端视口（< 1024px，对应 Tailwind 的 lg 断点） */
export function isMobile(): boolean {
  return typeof window !== "undefined" && window.innerWidth < 1024;
}

/** 是否为桌面端视口（>= 1024px，对应 Tailwind 的 lg 断点） */
export function isDesktop(): boolean {
  return typeof window !== "undefined" && window.innerWidth >= 1024;
}

/**
 * 获取类型值
 * @param type 类型枚举值
 * @returns 类型值
 */
export function getTypeName(type: number): string {
  switch (type) {
    case 1:
      return "JPEG";
    case 2:
      return "PNG";
    case 3:
      return "GIF";
    case 4:
      return "WebP";
    case 5:
      return "BMP";
    case 6:
      return "SVG";
    default:
      return "未知";
  }
}
