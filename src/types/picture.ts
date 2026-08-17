/**
 * 图片资源响应类型
 */
export interface PictureResource {
  /** 图片ID */
  id: number;
  /** 图片地址 */
  file_url: string;
  /** 缩略图地址 */
  thumb_url: string;
  /** 图片标题 */
  title: string;
  /** 图片大小，单位：字节（B） */
  size: number;
  /** 日期 (例如: "2026-08-08") */
  date: string;
  /** 图片类型 */
  type: number;
  /** 是否已收藏 */
  starred: boolean;
  /** 所属目录ID */
  folder_id: number;
  /** 标签名称列表 */
  tags: string[];
}
