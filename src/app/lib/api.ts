const BASE = "/app/pichub";

/** 提取后端错误信息 */
export async function apiError(
  res: Response,
  fallback: string,
): Promise<Error> {
  try {
    const json = await res.json();
    return new Error(json.msg ?? fallback);
  } catch {
    return new Error(fallback);
  }
}

/**
 * 统一 API 客户端 —— 自动在所有路径前添加 /app/pichub 前缀。
 *
 * 用法示例：
 *   import { api, apiError } from "@/app/lib/api";
 *
 *   // GET 请求
 *   const res = await api.fetch("/api/tags");
 *   // POST JSON
 *   const res = await api.fetch("/api/folders", {
 *     method: "POST",
 *     json: { name: "新目录" },
 *   });
 *   // FormData 上传
 *   const res = await api.fetch("/api/pictures", {
 *     method: "POST",
 *     formData,
 *   });
 *   // 不自动抛错（自己处理响应）
 *   const res = await api.fetch("/api/tags", { throwOnError: false });
 */
interface ApiOptions extends Omit<RequestInit, "body"> {
  /** JSON 请求体（自动设置 Content-Type） */
  json?: unknown;
  /** FormData 请求体（不设置 Content-Type，由浏览器自动处理） */
  formData?: FormData;
  /** 默认 true —— 非 2xx 响应自动 throw；设为 false 可自行处理 */
  throwOnError?: boolean;
}

export const api = {
  async fetch(url: string, options: ApiOptions = {}): Promise<Response> {
    const { json, formData, throwOnError = true, ...init } = options;

    let body = null
    if (json != null) {
      init.headers = {
        "Content-Type": "application/json",
        ...(init.headers as Record<string, string> | undefined),
      };
      body = JSON.stringify(json);
    } else if (formData != null) {
      // 不设置 Content-Type，让浏览器自动带 boundary
      body = formData;
    }

    const res = await fetch(`${BASE}${url}`, {
      ...init,
      body
    });
    if (throwOnError && !res.ok) {
      throw await apiError(res, "请求失败");
    }
    return res;
  },
};
