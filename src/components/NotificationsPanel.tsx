import { cn } from "cn";
import {
  Bell,
  BellRing,
  CheckCircle2,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import type { NotificationItem } from "@/types/notification";
import { toast } from "@/components/ui/toast";

interface NotificationsPanelProps {
  notifications: NotificationItem[];
  runningCount: number;
  /** 清空全部通知 */
  onClear: () => Promise<void>;
  /** 附加到根容器的类名（如搜索时隐藏） */
  className?: string;
}

/** 相对时间显示（刚刚 / xx 分钟前 / xx 小时前 / xx 天前） */
function formatRelativeTime(value: string): string {
  if (!value) return "";
  const time = new Date(value.replace(" ", "T")).getTime();
  if (Number.isNaN(time)) return "";
  const diff = Math.max(0, Date.now() - time);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return "刚刚";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  return `${Math.floor(hour / 24)} 天前`;
}

/** scan 类型通知渲染（扫描任务进度） */
function ScanItem({ notification }: { notification: NotificationItem }) {
  const isRunning = notification.status === 1;
  const message = notification.message ?? {};

  return (
    <div className="px-3.5 py-2.5 hover:bg-accent/50 transition-colors">
      <div className="flex items-center gap-2">
        {isRunning ? (
          <Loader2 size={15} className="animate-spin text-primary shrink-0" />
        ) : notification.status === 2 ? (
          <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
        ) : (
          <XCircle size={15} className="text-red-500 shrink-0" />
        )}
        <span className="text-sm font-medium text-foreground truncate flex-1">
          {message.folder_name}
        </span>
        <span className="text-[11px] text-muted-foreground shrink-0">
          {formatRelativeTime(notification.created_at)}
        </span>
      </div>
      <div className="mt-1 ml-6 text-xs text-muted-foreground flex items-center gap-1.5">
        {isRunning ? (
          <>
            <RefreshCw size={11} className="animate-spin" />
            <span>扫描中：已处理 {message.processed ?? 0} 个文件</span>
          </>
        ) : notification.status === 2 ? (
          <span className="text-emerald-600 dark:text-emerald-400">
            成功：导入 {message.imported ?? 0} 张图片
          </span>
        ) : (
          <span className="text-red-500 line-clamp-1">
            {message.error || "扫描失败"}
          </span>
        )}
      </div>
    </div>
  );
}

/** 按通知类型分发渲染（未来新增类型在此扩展） */
function NotificationItem({
  notification,
}: {
  notification: NotificationItem;
}) {
  switch (notification.type) {
    case 1:
      return <ScanItem notification={notification} />;
    default:
      return (
        <div className="px-3.5 py-2.5 text-sm text-muted-foreground">
          未知通知类型：{notification.type}
        </div>
      );
  }
}

/** 页头通知图标 + 通知下拉面板（通用通知中心） */
export function NotificationsPanel({
  notifications,
  runningCount,
  onClear,
  className,
}: NotificationsPanelProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={cn("relative shrink-0", className)}>
      <button
        onClick={() => setOpen(!open)}
        className="relative p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
        aria-label="通知"
      >
        {runningCount > 0 ? <BellRing size={18} /> : <Bell size={18} />}
        {runningCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] leading-4 text-center font-semibold">
            {runningCount}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* 点击外部关闭 */}
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-1 w-80 bg-popover text-popover-foreground rounded-xl shadow-lg border border-border z-50 overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border">
              <span className="text-sm font-semibold">通知</span>
              <button
                onClick={async () => {
                  try {
                    await onClear();
                    toast.add({ type: "success", description: "通知已清空" });
                  } catch {
                    toast.add({
                      type: "error",
                      description: "清空通知失败",
                      priority: "high",
                    });
                  }
                }}
                disabled={notifications.length === 0}
                className="text-[11px] text-muted-foreground hover:text-red-500 disabled:opacity-40 disabled:hover:text-muted-foreground transition-colors"
              >
                清空
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto py-1">
              {notifications.length === 0 ? (
                <p className="px-3.5 py-6 text-sm text-muted-foreground text-center">
                  暂无通知
                </p>
              ) : (
                notifications.map((notification) => (
                  <NotificationItem
                    key={notification.id}
                    notification={notification}
                  />
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
