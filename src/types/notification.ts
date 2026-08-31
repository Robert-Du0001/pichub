/** 通知类型（1=scan，未来可扩展） */
export type NotificationType = 1;

/** 通知状态（1=进行中 2=成功 3=失败） */
export type NotificationStatus = 1 | 2 | 3;

/** scan 类型通知内容（message JSON 对象） */
export interface ScanNotificationMessage {
  folder_id?: number;
  folder_name?: string;
  processed?: number;
  imported?: number;
  error?: string;
}

/**
 * 通用通知（对应后端 dto.NotificationResponseData）
 * message 为 JSON 对象，字段按类型自定义
 */
export interface NotificationResource {
  id: number;
  type: NotificationType;
  status: NotificationStatus;
  message: ScanNotificationMessage;
  created_at: string;
  updated_at: string;
}
