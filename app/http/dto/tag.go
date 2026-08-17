package dto

// @Description 创建标签的请求参数
type TagStoreRequest struct {
	Name string `json:"name" type:"string" required:"true" example:"证件" title:"标签名" maxLength:"50"`
}
