package models

// 标签
type Tag struct {
	ID uint `gorm:"primaryKey" json:"id"`
	// 所属用户ID
	UserID uint `json:"user_id"`
	// 标签名
	Name string `json:"name"`
}
