package dto

// @Enum SortByEnum
type SortByEnum struct {
	SortByEnum string `enum:"name,size,date" example:"name" title:"排序字段"`
}

// @Enum SortOrderEnum
type SortOrderEnum struct {
	SortOrderEnum string `enum:"asc,desc" example:"asc" title:"排序方式"`
}

// @Description 操作成功
type OkResponse[T any] struct {
	Msg  string `json:"msg" required:"true" title:"响应消息" description:"操作成功响应信息" example:"操作成功"`
	Data T      `json:"data" required:"true" title:"响应数据" description:"响应数据"`
}

// @Description 参数错误
type BadRequestResponse struct {
	Msg  string                       `json:"msg" required:"true" title:"响应消息" description:"参数错误响应信息" example:"参数错误"`
	Data map[string]map[string]string `json:"data" required:"true" title:"响应数据" description:"错误验证信息" example:"{\"name\":{\"required\":\"The name field is required.\"}}"`
}

// @Description 鉴权失败
type UnauthorizedResponse struct {
	Msg string `json:"msg" required:"true" title:"响应消息" description:"身份验证失败响应信息" example:"身份验证失败[E1]"`
}

// @Description 服务端错误
type InternalServerErrorResponse struct {
	Msg string `json:"msg" required:"true" title:"响应消息" description:"服务端错误响应信息" example:"检索数据失败失败[E1]"`
}
