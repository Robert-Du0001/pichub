package dto

// UserShowResponseData 获取用户信息的响应数据
type UserShowResponseData struct {
	// 飞牛用户ID
	UserID uint `json:"user_id" type:"integer" validate:"required" example:"1000" title:"飞牛用户ID"`
	// 是否是管理员
	IsAdmin bool `json:"is_admin" type:"boolean" validate:"required" example:"true" title:"是否是管理员"`
	// 飞牛用户名
	UserName string `json:"user_name" type:"string" validate:"required" example:"admin" title:"飞牛用户名"`
}
