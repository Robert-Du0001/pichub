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
    default:
      return "未知";
  }
}
