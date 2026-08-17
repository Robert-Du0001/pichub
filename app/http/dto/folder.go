package dto

// @Description 获取目录列表的响应数据
type FolderIndexResponseData struct {
	ID       uint   `json:"id" type:"integer" required:"true" example:"1" title:"目录ID"`
	Name     string `json:"name" type:"string" required:"true" example:"个人资料" title:"目录名" maxLength:"50"`
	ParentID uint   `json:"parent_id" type:"integer" required:"true" example:"0" title:"目录父级ID"`
}

// @Description 创建目录的请求参数
type FolderStoreRequest struct {
	Name     string `form:"name" type:"string" required:"true" example:"个人资料" title:"目录名" maxLength:"50"`
	ParentID uint   `form:"parent_id" type:"integer" example:"0" title:"目录父级ID" description:"若没有父级则可以不传或传0"`
}
