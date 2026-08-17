package dto

// @Description 获取目录列表的响应数据
type UserShowResponseData struct {
	UserID   uint   `json:"user_id" type:"integer" required:"true" example:"1000" description:"飞牛用户ID"`
	IsAdmin  bool   `json:"is_admin" type:"bool" required:"true" example:"true" description:"是否是管理员"`
	UserName string `json:"user_name" type:"string" required:"true" example:"admin" description:"飞牛用户名"`
}
