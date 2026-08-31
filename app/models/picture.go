package models

import (
	"strings"

	"github.com/goravel/framework/database/orm"
	"github.com/goravel/framework/support/carbon"
)

type PictureType uint8

const (
	PictureTypeJPEG PictureType = iota + 1
	PictureTypePNG
	PictureTypeGIF
	PictureTypeWebP
	PictureTypeBMP
	PictureTypeSVG
)

// Extensions 返回该类型对应的文件扩展名列表
func (t PictureType) Extensions() []string {
	switch t {
	case PictureTypeJPEG:
		return []string{".jpg", ".jpeg"}
	case PictureTypePNG:
		return []string{".png"}
	case PictureTypeGIF:
		return []string{".gif"}
	case PictureTypeWebP:
		return []string{".webp"}
	case PictureTypeBMP:
		return []string{".bmp"}
	case PictureTypeSVG:
		return []string{".svg"}
	default:
		return nil
	}
}

// String 返回图片类型的可读名称
func (t PictureType) String() string {
	switch t {
	case PictureTypeJPEG:
		return "JPEG"
	case PictureTypePNG:
		return "PNG"
	case PictureTypeGIF:
		return "GIF"
	case PictureTypeWebP:
		return "WebP"
	case PictureTypeBMP:
		return "BMP"
	case PictureTypeSVG:
		return "SVG"
	default:
		return "未知"
	}
}

// PictureTypeFromExt 根据文件扩展名获取图片类型，不支持的类型返回 0
func PictureTypeFromExt(ext string) PictureType {
	switch strings.ToLower(ext) {
	case ".jpg", ".jpeg":
		return PictureTypeJPEG
	case ".png":
		return PictureTypePNG
	case ".gif":
		return PictureTypeGIF
	case ".webp":
		return PictureTypeWebP
	case ".bmp":
		return PictureTypeBMP
	case ".svg":
		return PictureTypeSVG
	default:
		return 0
	}
}

type Picture struct {
	orm.Model
	orm.SoftDeletes

	// 所属用户ID
	UserID uint
	// 所属文件夹
	FolderID uint
	// 图片地址
	Src string
	// 缩略图地址
	ThumbnailSrc string
	// 图片名
	Title string
	// 上传日期
	Date carbon.Date
	// 单位：字节（B）
	Size uint
	// 图片类型
	Type PictureType
	// 是否收藏
	Starred bool

	// 多对多标签
	Tags []Tag `gorm:"many2many:picture_tag" json:"tags,omitempty"`
}
