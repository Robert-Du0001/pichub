package models

// Folder 目录
type Folder struct {
	ID uint `gorm:"primaryKey" json:"id"`
	// 所属用户ID
	UserID uint `json:"user_id"`
	// 父级目录
	ParentID uint `json:"parent_id" form:"parent_id"`
	// 目录名
	Name string
}
