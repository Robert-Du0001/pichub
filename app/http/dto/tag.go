package dto

// TagItem 标签
type TagItem struct {
	// 标签ID
	ID uint `json:"id" type:"integer" validate:"required" example:"1" title:"标签ID"`
	// 标签名
	Name string `json:"name" type:"string" validate:"required" example:"证件" title:"标签名" maxLength:"50"`
}

// TagStoreRequest 创建标签的请求参数
type TagStoreRequest struct {
	// 标签名
	Name string `json:"name" type:"string" validate:"required" example:"证件" title:"标签名" maxLength:"50"`
}
