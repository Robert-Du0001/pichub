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
    const res = await fetch("/app/pichub/api" + url, options);

    const rawJson: ApiResponse<T> = await res.json().catch(() => ({
      msg: "解析 JSON 数据失败",
      data: null as any,
    }));

    // 特殊状态码优先处理
    if (res.ok) {
      return rawJson;
    }

    throw new ApiError(res.status, rawJson.msg || "发生错误！", rawJson.data);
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
};
