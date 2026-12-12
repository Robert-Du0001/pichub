package dto

// NotificationResponseData 通知响应数据（通用通知结构，message 为各类型自定义的 JSON 对象）
type NotificationResponseData struct {
	// 通知ID
	ID uint `json:"id" type:"integer" validate:"required" example:"1" title:"通知ID"`
	// 通知类型：1-扫描
	Type uint `json:"type" type:"integer" validate:"required" example:"1" title:"通知类型"`
	// 通知状态：1-进行中，2-成功，3-失败
	Status uint `json:"status" type:"integer" validate:"required" example:"1" title:"通知状态"`
	// 通知内容，JSON 对象，各类型自定义字段
	Message map[string]any `json:"message" type:"object" title:"通知内容"`
	// 创建时间
	CreatedAt string `json:"created_at" type:"string" validate:"required" example:"2026-08-29 14:00:00" title:"创建时间"`
	// 更新时间
	UpdatedAt string `json:"updated_at" type:"string" validate:"required" example:"2026-08-29 14:00:05" title:"更新时间"`
}
