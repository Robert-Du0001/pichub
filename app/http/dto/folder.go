package dto

// FolderIndexResponseData 获取目录列表的响应数据
type FolderIndexResponseData struct {
	// 目录ID
	ID uint `json:"id" type:"integer" validate:"required" example:"1" title:"目录ID"`
	// 目录名
	Name string `json:"name" type:"string" validate:"required" example:"个人资料" title:"目录名" maxLength:"50"`
	// 目录父级ID
	ParentID uint `json:"parent_id" type:"integer" validate:"required" example:"0" title:"目录父级ID"`
	// 挂载路径，非空表示该目录为挂载目录
	Path string `json:"path" type:"string" validate:"required" example:"/volume1/pichub" title:"挂载路径"`
	// 扫描布局：1-按原目录布局，2-平铺扫描
	ScanLayout int `json:"scan_layout" type:"integer" validate:"required" example:"1" title:"扫描布局"`
	// 目录下图片数量
	PictureCount int64 `json:"picture_count" type:"integer" validate:"required" example:"12" title:"目录下图片数量"`
}

// FolderStoreRequest 创建目录的请求参数
type FolderStoreRequest struct {
	// 目录名
	Name string `json:"name" form:"name" type:"string" validate:"required" example:"个人资料" title:"目录名" maxLength:"50"`
	// 目录父级ID，没有父级可以不传或传 0
	ParentID uint `json:"parent_id" form:"parent_id" type:"integer" example:"0" title:"目录父级ID"`
}

// FolderStoreResponseData 创建目录成功的响应数据
type FolderStoreResponseData struct {
	// 目录ID
	ID uint `json:"id" type:"integer" validate:"required" example:"1" title:"目录ID"`
	// 目录名
	Name string `json:"name" type:"string" validate:"required" example:"个人资料" title:"目录名" maxLength:"50"`
	// 目录父级ID
	ParentID uint `json:"parent_id" type:"integer" validate:"required" example:"0" title:"目录父级ID"`
}

// FolderRenameRequest 重命名目录的请求参数
type FolderRenameRequest struct {
	// 目录名
	Name string `json:"name" form:"name" type:"string" validate:"required" example:"新的目录名" title:"目录名" maxLength:"50"`
}

// FolderMountItem 挂载目录配置项（挂载路径 + 对应目录 + 扫描布局）
type FolderMountItem struct {
	// 对应应用内目录的 ID，不允许为根目录
	FolderID uint `json:"folder_id" type:"integer" validate:"required" example:"3" title:"对应目录ID"`
	// 挂载路径，只能是绝对路径
	Path string `json:"path" type:"string" validate:"required" example:"/volume1/pichub" title:"挂载路径"`
	// 扫描布局：1-按原目录布局，2-平铺扫描
	ScanLayout int `json:"scan_layout" type:"integer" validate:"required" example:"1" title:"扫描布局"`
}
