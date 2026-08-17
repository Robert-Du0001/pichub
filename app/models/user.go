package models

import (
	"github.com/goravel/framework/database/orm"
)

// User 用户
type User struct {
	orm.Model

	FnID string
}

// UserID 用户ID上下文键名
const UserID = "userID"

// FnUser 飞牛用户上下文键名
const FnUser = "fnUser"

// FnUserHeader 飞牛网关获取的数据
type FnUserHeaderT struct {
	UserID   string
	IsAdmin  string
	UserName string
}
