import type { NotificationResponseData } from "./dto";

/** scan 类型通知内容（message JSON 对象） */
export interface ScanNotificationMessage {
  folder_id?: number;
  folder_name?: string;
  processed?: number;
  imported?: number;
  error?: string;
}

/**
 * 通用通知：字段来自 tygo 生成的 `NotificationResponseData`，
 * 这里只把 `message` 从 `Record<string, any>` 收窄成 scan 的已知结构
 */
export type NotificationItem = Omit<NotificationResponseData, "message"> & {
  message: ScanNotificationMessage;
};
