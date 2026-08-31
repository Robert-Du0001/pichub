package models

import (
	"github.com/goravel/framework/database/orm"
)

// UserID 用户ID上下文键名
const UserID = "userID"

// FnUser 飞牛用户上下文键名
const FnUser = "fnUser"

// User 用户
type User struct {
	orm.Model

	// 飞牛ID
	FnID string
}

// FnUserHeader 飞牛网关获取的数据
type FnUserHeaderT struct {
	UserID   string
	IsAdmin  string
	UserName string
}
