package dto

// @Description 通知响应数据（通用通知结构，message 为各类型自定义的 JSON 对象）
type NotificationResponseData struct {
	ID        uint           `json:"id" type:"integer" required:"true" example:"1" title:"通知ID"`
	Type      uint           `json:"type" type:"integer" required:"true" example:"1" title:"通知类型" description:"1=扫描"`
	Status    uint           `json:"status" type:"integer" required:"true" example:"1" title:"通知状态" description:"1=进行中 2=成功 3=失败"`
	Message   map[string]any `json:"message" type:"object" required:"false" title:"通知内容" description:"JSON 对象，各类型自定义字段"`
	CreatedAt string         `json:"created_at" type:"string" required:"true" example:"2026-08-29 14:00:00" title:"创建时间"`
	UpdatedAt string         `json:"updated_at" type:"string" required:"true" example:"2026-08-29 14:00:05" title:"更新时间"`
}
