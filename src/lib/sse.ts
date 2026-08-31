import { API_BASE, ApiError } from "@/lib/api";

/**
 * 基于 fetch 的 SSE 客户端（保留自定义请求头，适配网关鉴权；
 * 原生 EventSource 无法携带自定义 Header）
 * @param url    相对 API_BASE 的路径，如 "/notifications/stream"
 * @param onEvent 收到 data 帧时回调（已解析的 JSON）
 * @param signal  AbortSignal，用于主动断开连接
 * @returns Promise，流结束或出错时结束
 */
export async function openSse(
  url: string,
  onEvent: (data: any) => void,
  signal?: AbortSignal,
): Promise<void> {
  const headers: Record<string, string> = {
    Accept: "text/event-stream",
    ...(import.meta.env.DEV ? { "X-Trim-Userid": "1000" } : {}),
  };

  const res = await fetch(API_BASE + url, { headers, signal });
  if (!res.ok || !res.body) {
    throw new ApiError(res.status, `SSE 连接失败（${res.status}）`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // SSE 事件以空行分隔，逐条解析
      let sepIdx: number;
      while ((sepIdx = buffer.indexOf("\n\n")) !== -1) {
        const raw = buffer.slice(0, sepIdx);
        buffer = buffer.slice(sepIdx + 2);
        const dataLine = raw
          .split("\n")
          .find((line) => line.startsWith("data:"));
        if (!dataLine) continue;
        const payload = dataLine.slice(5).trim();
        if (!payload) continue;
        try {
          onEvent(JSON.parse(payload));
        } catch {
          // 忽略无法解析的帧
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
