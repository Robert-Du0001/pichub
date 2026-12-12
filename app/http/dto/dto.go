package dto

// OkResponse 操作成功
type OkResponse[T any] struct {
	// 响应消息
	Msg string `json:"msg" validate:"required" title:"响应消息" description:"操作成功响应信息" example:"操作成功"`
	// 响应数据
	Data T `json:"data" validate:"required" title:"响应数据" description:"响应数据"`
}

// EmptyData 无附加数据的成功响应，运行时恒为 `{}`
type EmptyData struct{}

// BadRequestResponse 参数错误
type BadRequestResponse struct {
	// 响应消息
	Msg string `json:"msg" validate:"required" title:"响应消息" description:"参数错误响应信息" example:"参数错误"`
	// 字段级校验错误，形如 {"name":{"required":"..."}}；对象示例 swag 解析不了，只留类型
	Data map[string]map[string]string `json:"data" validate:"required" title:"响应数据" description:"错误验证信息"`
}

// UnauthorizedResponse 鉴权失败
type UnauthorizedResponse struct {
	// 响应消息
	Msg string `json:"msg" validate:"required" title:"响应消息" description:"身份验证失败响应信息" example:"身份验证失败[E1]"`
}

// InternalServerErrorResponse 服务端错误
type InternalServerErrorResponse struct {
	// 响应消息
	Msg string `json:"msg" validate:"required" title:"响应消息" description:"服务端错误响应信息" example:"检索数据失败失败[E1]"`
}
