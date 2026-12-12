/** API 请求基础路径 */
export const API_BASE = "/app/pichub/api";

/**
 * API 统一响应结构
 */
export type ApiResponse<T = any> = {
  msg: string;
  data: T;
};

/**
 * 结构化 API 错误类（方便 React Query 或 组件精准抓取错误码和消息）
 */
export class ApiError extends Error {
  status: number;
  data?: any;

  constructor(status: number, message: string, data?: any) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export type ApiMethod = "GET" | "POST" | "PUT" | "DELETE";

/**
 * 封装 Fetch 请求
 */
export async function request<T = any>(
  method: ApiMethod,
  url: string,
  data?: any,
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {
    ...(import.meta.env.DEV ? { "X-Trim-Userid": "1000" } : {}),
  };

  const options: RequestInit = {
    method,
    headers,
  };

  if (method !== "GET" && data) {
    if (data instanceof FormData) {
      options.body = data; // FormData 会让浏览器自动加上正确的 Content-Type 边界
    } else {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(data);
    }
  }

  try {
    const res = await fetch(API_BASE + url, options);

    const rawJson: ApiResponse<T> = await res.json().catch(() => ({
      msg: "解析 JSON 数据失败",
      data: null as any,
    }));

    // 特殊状态码优先处理
    if (res.ok) {
      return rawJson;
    }

    // 框架层直接返回的错误（413 体积超限、408 超时）不是 JSON，body 解析会失败，
    // 这里给一句能看懂的话，别让用户看到"解析 JSON 数据失败"
    let message = rawJson.msg || "发生错误！";
    if (res.status === 413) {
      message = "文件太大，超出了服务器允许的上传体积";
    } else if (res.status === 408 || res.status === 504) {
      message = "请求超时，请重试（大图片上传时可能出现）";
    }

    throw new ApiError(res.status, message, rawJson.data);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    console.error("网络请求失败:", error);
    throw new ApiError(500, "网络请求失败，请检查网络连接！");
  }
}

/**
 * 封装下载请求（返回 Blob，适用于非 JSON 的二进制响应，如 zip）
 * 失败时同样抛出 ApiError，与 request 保持一致
 */
export async function requestBlob<T = Blob>(
  method: ApiMethod,
  url: string,
  data?: any,
): Promise<T> {
  const headers: Record<string, string> = {
    ...(import.meta.env.DEV ? { "X-Trim-Userid": "1000" } : {}),
  };

  const options: RequestInit = {
    method,
    headers,
  };

  if (method !== "GET" && data) {
    if (data instanceof FormData) {
      options.body = data; // FormData 会让浏览器自动加上正确的 Content-Type 边界
    } else {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(data);
    }
  }

  try {
    const res = await fetch(API_BASE + url, options);

    if (res.ok) {
      return (await res.blob()) as T;
    }

    const rawJson = await res.json().catch(() => null);
    throw new ApiError(res.status, rawJson?.msg || "发生错误！", rawJson?.data);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    console.error("网络请求失败:", error);
    throw new ApiError(500, "网络请求失败，请检查网络连接！");
  }
}

export const api = {
  get: <T>(url: string) => request<T>("GET", url),
  post: <T>(url: string, data?: any) => request<T>("POST", url, data),
  put: <T>(url: string, data?: any) => request<T>("PUT", url, data),
  delete: <T>(url: string, data?: any) => request<T>("DELETE", url, data),
  /** 下载二进制文件（默认 POST，可通过第三个参数覆盖 method） */
  download: <T = Blob>(url: string, data?: any, method: ApiMethod = "POST") =>
    requestBlob<T>(method, url, data),
};
