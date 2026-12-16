/** 目录扫描布局：0-非挂载目录（自定义目录或挂载子目录），1-按原目录布局，2-平铺扫描 */
export const ScanLayoutEnum = {
  None: 0,
  Tree: 1,
  Flat: 2,
} as const;

export type ScanLayoutEnum =
  (typeof ScanLayoutEnum)[keyof typeof ScanLayoutEnum];

/** 通知类型（1=scan，未来可扩展） */
export type NotificationType = 1;

/** 通知状态（1=进行中 2=成功 3=失败） */
export type NotificationStatus = 1 | 2 | 3;
