package models

import (
	"github.com/goravel/framework/database/orm"
)

// NotificationType 通知类型
type NotificationType uint8

const (
	// NotificationTypeScan 扫描任务
	NotificationTypeScan NotificationType = 1
)

// NotificationStatus 通知状态
type NotificationStatus uint8

const (
	// NotificationStatusRunning 进行中
	NotificationStatusRunning NotificationStatus = 1
	// NotificationStatusSuccess 成功
	NotificationStatusSuccess NotificationStatus = 2
	// NotificationStatusFailed 失败
	NotificationStatusFailed NotificationStatus = 3
)

// Notification 通用通知（用于 SSE 实时推送进度）
type Notification struct {
	orm.Model
	// 所属用户ID
	UserID uint
	// 通知类型（1=scan）
	Type NotificationType
	// 状态（1=running 2=success 3=failed）
	Status NotificationStatus
	// 通知内容（JSON 字符串，各类型自定义字段，如 scan: {folder_id, folder_name, processed, imported, error}）
	Message string
}
