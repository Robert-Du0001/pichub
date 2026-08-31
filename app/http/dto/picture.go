package dto

import (
	"mime/multipart"

	"github.com/goravel/framework/support/carbon"
)

// @Enum TypeByEnum
type TypeByEnum struct {
	TypeByEnum uint8 `enum:"1,2,3,4,5" example:"1" title:"图片类型：1-jpg,2-png,3-fig,4-webp,5-bmp"`
}

// @Description 获取图片的请求参数
type PictureIndexRequest struct {
	Page       uint   `form:"page" type:"integer" required:"true" example:"1" title:"当前页数" minimum:"1"`
	Limit      uint   `form:"limit" type:"integer" required:"true" example:"100" title:"每页显示数" minimum:"100"`
	SortBy     string `form:"sort_by" $ref:"SortByEnum" required:"true"`
	SortOrder  string `form:"sort_order" $ref:"SortOrderEnum" required:"true"`
	Starred    bool   `form:"starred" type:"boolean" example:"true" title:"是否已收藏"`
	FolderID   uint   `form:"folder_id" type:"integer" example:"1" title:"目录ID" description:"会获取到此目录ID及其所有下级目录的全部图片"`
	WithinDays uint   `form:"within_days" type:"integer" example:"7" title:"最近几天" description:"查看最近几天添加的图片"`
	Search     string `form:"search" type:"string" example:"证件照" title:"关键字搜索"`
	TagIDs     string `form:"tag_ids" type:"string" example:"[1,2]" title:"标签ID"`
}

// @Description 获取图片的响应数据
type PictureIndexItem struct {
	ID       uint     `json:"id" type:"integer" required:"true" example:"1" title:"图片ID"`
	FileUrl  string   `json:"file_url" type:"string" required:"true" example:"/app/pichub/api/pictures/1/file" title:"图片地址"`
	ThumbUrl string   `json:"thumb_url" type:"string" required:"true" example:"/app/pichub/api/pictures/1/thumbnail" title:"缩略图地址"`
	Title    string   `json:"title" type:"string" required:"true" example:"证件照" title:"图片标题"`
	Size     uint     `json:"size" type:"integer" required:"true" example:"1578" title:"图片大小" description:"单位：字节（B）"`
	Date     string   `json:"date" type:"string" format:"date" required:"true" example:"2026-08-08" title:"日期"`
	Type     uint8    `json:"type" $ref:"TypeByEnum" required:"true"`
	Starred  bool     `json:"starred" type:"boolean" required:"true" title:"是否已收藏"`
	FolderID uint     `json:"folder_id" type:"integer" required:"true" example:"1" title:"所属目录ID"`
	Tags     []string `json:"tags" type:"array" required:"true" example:"[1,2]" title:"标签ID"`
}

// @Description 获取图片的响应数据
type PictureIndexResponseData struct {
	Items []PictureIndexItem `json:"items" required:"true" title:"图片数据"`
	Total int64              `json:"total" type:"integer" required:"true" example:"100" title:"图片总数"`
	Page  uint               `json:"page" type:"integer" required:"true" example:"1" title:"当前页数" minimum:"1"`
}

// @Description 获取图片成功的响应
type OkPictureIndexResponse struct {
	Msg  string                   `json:"msg" required:"true" title:"响应消息" description:"操作成功响应信息" example:"操作成功"`
	Data PictureIndexResponseData `json:"data" required:"true" title:"响应数据" description:"响应数据"`
}

// @Description 添加图片的请求参数
type PictureStoreRequest struct {
	Image    *multipart.FileHeader `form:"image" required:"true" title:"上传的图片"`
	Title    string                `form:"title" type:"string" required:"true" title:"图片标题" example:"证件照" maximum:"100"`
	FolderID uint                  `form:"folder_id" type:"integer" required:"true" title:"所属文件夹ID" example:"1" minimum:"1"`
	TagIDs   string                `form:"tag_ids" type:"string" title:"图片标签ID" description:"多个标签ID用逗号分隔" example:"1,2"`
}

// @Description 获取统计图片的响应数据
type PictureStatsResponseData struct {
	Total   int64 `json:"total" type:"integer" required:"true" title:"统计所有图片的总数" example:"100"`
	Starred int64 `json:"starred" type:"integer" required:"true" title:"统计收藏图片的总数" example:"20"`
	Recent  int64 `json:"recent" type:"integer" required:"true" title:"统计最近上传图片的总数" example:"5"`
	Trash   int64 `json:"trash" type:"integer" required:"true" title:"统计回收站图片的总数" example:"12"`
}

// @Description 获取回收站图片的数据
type PictureTrashItem struct {
	PictureIndexItem
	DeletedAt carbon.Date `json:"deleted_at" type:"string" format:"date" required:"true" title:"删除时间"`
}

// @Description 获取回收站图片的响应数据
type OkPictureTrashItemResponse struct {
	Msg  string             `json:"msg" required:"true" title:"响应消息" description:"操作成功响应信息" example:"操作成功"`
	Data []PictureTrashItem `json:"data" required:"true" title:"响应数据" description:"响应数据"`
}

// @Description 清空回收站图片的响应数据
type PictureDeleteTrashResponseData struct {
	Count int `json:"count" type:"integer" required:"true" title:"清空回收站图片的总数" example:"45"`
}

// @Description 切换收藏状态的响应数据
type PictureToggleStarResponseData struct {
	Starred bool `json:"starred" type:"boolean" required:"true" title:"切换成的收藏状态" example:"true"`
}

// @Description 修改图片的请求参数
type PictureUpdateRequest struct {
	ID       uint   `json:"id" form:"id" type:"integer" required:"true" title:"要修改的图片ID" example:"1" minimum:"1"`
	Title    string `json:"title" form:"title" type:"string" required:"true" title:"图片标题" example:"证件照" maximum:"100"`
	FolderID uint   `json:"folder_id" form:"folder_id" type:"integer" required:"true" title:"所属文件夹ID" example:"1" minimum:"1"`
	TagIDs   []uint `json:"tag_ids" form:"tag_ids" type:"array" title:"图片标签ID" example:"[1,2]"`
}

// @Description 批量操作图片的请求参数
type PictureBatchRequest struct {
	IDs []uint `json:"ids" form:"ids" type:"array" required:"true" title:"图片ID列表" description:"要批量操作的图片ID" example:"[1,2,3]" minItems:"1"`
}

// @Description 批量移动图片的请求参数
type PictureBatchMoveRequest struct {
	IDs      []uint `json:"ids" form:"ids" type:"array" required:"true" title:"图片ID列表" description:"要移动的图片ID" example:"[1,2,3]" minItems:"1"`
	FolderID uint   `json:"folder_id" form:"folder_id" type:"integer" required:"true" title:"目标目录ID" example:"5" minimum:"1"`
}

// @Description 批量操作成功的响应数据
type PictureBatchResponseData struct {
	Count int `json:"count" type:"integer" required:"true" title:"操作成功的图片数量" example:"3"`
}
