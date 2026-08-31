package dto

// @Description 获取目录列表的响应数据
type FolderIndexResponseData struct {
	ID           uint   `json:"id" type:"integer" required:"true" example:"1" title:"目录ID"`
	Name         string `json:"name" type:"string" required:"true" example:"个人资料" title:"目录名" maxLength:"50"`
	ParentID     uint   `json:"parent_id" type:"integer" required:"true" example:"0" title:"目录父级ID"`
	Path         string `json:"path" type:"string" required:"true" example:"/volume1/pichub" title:"挂载路径" description:"非空表示该目录为挂载目录"`
	ScanLayout   int    `json:"scan_layout" type:"integer" required:"true" example:"1" title:"扫描布局" description:"1-按原目录布局，2-平铺扫描"`
	PictureCount int64  `json:"picture_count" type:"integer" required:"true" example:"12" title:"目录下图片数量"`
}

// @Description 创建目录的请求参数
type FolderStoreRequest struct {
	Name     string `form:"name" type:"string" required:"true" example:"个人资料" title:"目录名" maxLength:"50"`
	ParentID uint   `form:"parent_id" type:"integer" example:"0" title:"目录父级ID" description:"若没有父级则可以不传或传0"`
}

// @Description 创建目录成功的响应数据
type FolderStoreResponseData struct {
	ID       uint   `json:"id" type:"integer" required:"true" example:"1" title:"目录ID"`
	Name     string `json:"name" type:"string" required:"true" example:"个人资料" title:"目录名" maxLength:"50"`
	ParentID uint   `json:"parent_id" type:"integer" required:"true" example:"0" title:"目录父级ID"`
}

// @Description 重命名目录的请求参数
type FolderRenameRequest struct {
	Name string `form:"name" type:"string" required:"true" example:"新的目录名" title:"目录名" maxLength:"50"`
}

// @Description 挂载目录配置项（挂载路径 + 对应目录 + 扫描布局）
type FolderMountItem struct {
	FolderID   uint   `json:"folder_id" type:"integer" required:"true" example:"3" title:"对应目录ID" description:"对应应用内目录的 ID，不允许为根目录"`
	Path       string `json:"path" type:"string" required:"true" example:"/volume1/pichub" title:"挂载路径" description:"只能是绝对路径"`
	ScanLayout int    `json:"scan_layout" type:"integer" required:"true" example:"1" title:"扫描布局" description:"1-按原目录布局，2-平铺扫描"`
}
