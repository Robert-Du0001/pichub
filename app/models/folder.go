package models

import (
	"github.com/goravel/framework/database/orm"
)

// 目录
type Folder struct {
	orm.Model

	// 父级目录
	ParentId uint `form:"parent_id"`
	// 目录名
	Name string
}
