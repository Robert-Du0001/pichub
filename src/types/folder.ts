/**
 * 目录资源响应类型
 */
export interface FolderResource {
  id: number;
  name: string;
  parent_id: number;
  /** 挂载路径（非空表示该目录为挂载目录） */
  path: string;
  /** 扫描布局：1-按原目录布局，2-平铺扫描 */
  scan_layout: number;
  /** 目录下图片数量（用于挂载目录选择时禁用已关联文件的目录） */
  picture_count: number;
}

/** 创建目录成功的响应数据 */
export interface FolderStoreResponseData {
  id: number;
  name: string;
  parent_id: number;
}
