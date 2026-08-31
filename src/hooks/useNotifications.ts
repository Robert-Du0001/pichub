import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { NotificationResource } from "@/types/notification";
import { api } from "@/lib/api";
import { openSse } from "@/lib/sse";

const RECONNECT_DELAY = 3000;

/**
 * 通用通知 Hook（当前只有 scan 类型）
 * - 通过 SSE 持续接收当前用户的通知列表（断线自动重连）
 * - 任务从 running → success/failed 时，自动刷新图片 / 目录 / 统计
 */
export function useNotifications() {
  const queryClient = useQueryClient();
  const [notifications, setNotifications] = useState<NotificationResource[]>(
    [],
  );
  const [connected, setConnected] = useState(false);
  // 记录已知通知状态，用于检测「完成」转换
  const statusRef = useRef<Map<number, NotificationResource["status"]>>(
    new Map(),
  );
  // 记录已知通知 id，用于捕捉「首次见到已完成」的快任务
  const seenIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    let disposed = false;
    let abort: AbortController | null = null;

    const applyNotifications = (next: NotificationResource[]) => {
      if (disposed) return;
      setNotifications(next);

      // 检测「任务完成」触发数据刷新，两种途径：
      // 1) 观察到 running → success/failed 的转换（长任务）；
      // 2) 首次见到已完成（终态）的扫描通知 —— 覆盖 <1s 就扫完、SSE 从未看到 running 态的快任务
      const prev = statusRef.current;
      const hasNewFinished = next.some((n) => {
        if (n.status === 1) return false;
        if (!seenIdsRef.current.has(n.id)) return true;
        return prev.get(n.id) === 1;
      });
      if (hasNewFinished) {
        queryClient.invalidateQueries({ queryKey: ["pictures"] });
        queryClient.invalidateQueries({ queryKey: ["folders"] });
        queryClient.invalidateQueries({ queryKey: ["pictures", "stats"] });
      }
      // 记录已知 id 与状态
      next.forEach((n) => seenIdsRef.current.add(n.id));
      statusRef.current = new Map(next.map((n) => [n.id, n.status]));
    };

    const connect = async () => {
      // 先拉一次静态列表，保证面板打开即有数据
      try {
        const res = await api.get<NotificationResource[]>("/notifications");
        if (!disposed) applyNotifications(res.data);
      } catch {
        // 忽略：SSE 首帧也会带来数据
      }

      if (disposed) return;
      abort = new AbortController();
      setConnected(true);

      try {
        await openSse(
          "/notifications/stream",
          (payload) => {
            const data = (payload as { data?: NotificationResource[] })?.data;
            if (Array.isArray(data)) applyNotifications(data);
          },
          abort.signal,
        );
      } catch {
        // 流中断 / 出错
      } finally {
        if (!disposed) {
          setConnected(false);
          // 断线自动重连
          setTimeout(connect, RECONNECT_DELAY);
        }
      }
    };

    connect();

    return () => {
      disposed = true;
      abort?.abort();
    };
  }, [queryClient]);

  const clearNotifications = async () => {
    await api.delete("/notifications");
    // 本地状态与状态记录一并清空（SSE 下一帧也会推空列表，保持一致）
    setNotifications([]);
    statusRef.current = new Map();
    seenIdsRef.current = new Set();
  };

  return {
    notifications,
    connected,
    runningCount: notifications.filter((n) => n.status === 1).length,
    clearNotifications,
  };
}
