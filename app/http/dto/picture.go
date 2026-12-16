package dto

import (
	"mime/multipart"

	"github.com/goravel/framework/support/carbon"
)

// PictureIndexRequest 获取图片的请求参数
type PictureIndexRequest struct {
	// 当前页数
	Page uint `json:"page" form:"page" type:"integer" validate:"required" example:"1" title:"当前页数" minimum:"1"`
	// 每页显示数
	Limit uint `json:"limit" form:"limit" type:"integer" validate:"required" example:"100" title:"每页显示数" minimum:"10"`
	// 排序字段
	// 	* name - 名称
	// 	* size - 大小
	// 	* date - 日期
	SortBy string `json:"sort_by" form:"sort_by" type:"string" validate:"required" enums:"name,size,date" example:"name" title:"排序字段"`
	// 排序方式
	// 	* asc - 升序
	// 	* desc - 降序
	SortOrder string `json:"sort_order" form:"sort_order" type:"string" validate:"required" enums:"asc,desc" example:"asc" title:"排序方式"`
	// 是否只看已收藏
	Starred bool `json:"starred" form:"starred" type:"boolean" example:"true" title:"是否已收藏"`
	// 目录ID，只获取该目录下的直属图片（不含子目录）
	FolderID uint `json:"folder_id" form:"folder_id" type:"integer" example:"1" title:"目录ID"`
	// 查看最近几天添加的图片
	WithinDays uint `json:"within_days" form:"within_days" type:"integer" example:"7" title:"最近几天"`
	// 关键字搜索
	Search string `json:"search" form:"search" type:"string" example:"证件照" title:"关键字搜索"`
	// 标签ID，形如 [1,2]
	TagIDs string `json:"tag_ids" form:"tag_ids" type:"string" example:"1,2" title:"标签ID"`
}

// PictureIndexItem 获取图片的响应数据
type PictureIndexItem struct {
	// 图片ID
	ID uint `json:"id" type:"integer" validate:"required" example:"1" title:"图片ID"`
	// 图片地址
	FileUrl string `json:"file_url" type:"string" validate:"required" example:"/app/pichub/api/pictures/1/file" title:"图片地址"`
	// 缩略图地址
	ThumbUrl string `json:"thumb_url" type:"string" validate:"required" example:"/app/pichub/api/pictures/1/thumbnail" title:"缩略图地址"`
	// 图片标题
	Title string `json:"title" type:"string" validate:"required" example:"证件照" title:"图片标题"`
	// 图片大小，单位：字节（B）
	Size uint `json:"size" type:"integer" validate:"required" example:"1578" title:"图片大小"`
	// 日期，形如 2026-08-08
	Date string `json:"date" type:"string" format:"date" validate:"required" example:"2026-08-08" title:"日期"`
	// 图片类型
	// 	* 1 - jpg
	// 	* 2 - png
	// 	* 3 - fig
	// 	* 4 - webp
	// 	* 5 - bmp
	Type uint8 `json:"type" type:"integer" validate:"required" enums:"1,2,3,4,5" example:"1" title:"图片类型"`
	// 是否已收藏
	Starred bool `json:"starred" type:"boolean" validate:"required" title:"是否已收藏"`
	// 所属目录ID
	FolderID uint `json:"folder_id" type:"integer" validate:"required" example:"1" title:"所属目录ID"`
	// 标签名称列表
	Tags []string `json:"tags" type:"array" validate:"required" example:"证件,合影" title:"标签"`
}

// PictureIndexResponseData 获取图片的响应数据
type PictureIndexResponseData struct {
	// 图片数据
	Items []PictureIndexItem `json:"items" validate:"required" title:"图片数据"`
	// 图片总数
	Total int64 `json:"total" type:"integer" validate:"required" example:"100" title:"图片总数"`
	// 当前页数
	Page uint `json:"page" type:"integer" validate:"required" example:"1" title:"当前页数" minimum:"1"`
}

// OkPictureIndexResponse 获取图片成功的响应
type OkPictureIndexResponse struct {
	// 响应消息
	Msg string `json:"msg" validate:"required" title:"响应消息" description:"操作成功响应信息" example:"操作成功"`
	// 响应数据
	Data PictureIndexResponseData `json:"data" validate:"required" title:"响应数据" description:"响应数据"`
}

// PictureStoreRequest 添加图片的请求参数
type PictureStoreRequest struct {
	// 上传的图片
	Image *multipart.FileHeader `json:"image" form:"image" validate:"required" swaggertype:"string" format:"binary" title:"上传的图片"`
	// 图片标题
	Title string `json:"title" form:"title" type:"string" validate:"required" title:"图片标题" example:"证件照" maximum:"100"`
	// 所属文件夹ID
	FolderID uint `json:"folder_id" form:"folder_id" type:"integer" validate:"required" title:"所属文件夹ID" example:"1" minimum:"1"`
	// 图片标签ID，多个用逗号分隔
	TagIDs string `json:"tag_ids" form:"tag_ids" type:"string" title:"图片标签ID" example:"1,2"`
}

// PictureStoreResponseData 添加图片成功的响应数据
type PictureStoreResponseData struct {
	// 图片在存储盘上的相对路径
	Path string `json:"path" type:"string" validate:"required" example:"2026/08/uuid.jpg" title:"图片路径"`
}

// PictureEditByPathRequest 编辑保存图库外图片的请求参数
type PictureEditByPathRequest struct {
	// 处理后的图片
	Image *multipart.FileHeader `json:"image" form:"image" type:"string" validate:"required" swaggertype:"string" format:"binary" title:"处理后的图片"`
	// 原图片的绝对路径
	Path string `json:"path" form:"path" type:"string" validate:"required" example:"/vol1/Photos/example.jpg" title:"原图片路径"`
	// 保存方式
	// 	* overwrite - 覆盖原图
	// 	* copy - 保存为副本
	Mode string `json:"mode" form:"mode" type:"string" validate:"required" enums:"overwrite,copy" example:"overwrite" title:"保存方式"`
	// 导出文件的扩展名，含点号
	Ext string `json:"ext" form:"ext" type:"string" validate:"required" example:".jpg" title:"文件扩展名"`
}

// PictureEditRequest 编辑保存图片的请求参数
type PictureEditRequest struct {
	// 处理后的图片
	Image *multipart.FileHeader `json:"image" form:"image" validate:"required" swaggertype:"string" format:"binary" title:"处理后的图片"`
	// 保存方式
	// 	* overwrite - 覆盖原图
	// 	* copy - 保存为副本
	Mode string `json:"mode" form:"mode" type:"string" validate:"required" enums:"overwrite,copy" example:"overwrite" title:"保存方式"`
	// 导出文件的扩展名，含点号
	Ext string `json:"ext" form:"ext" type:"string" validate:"required" example:".jpg" title:"文件扩展名"`
}

// PictureEditResponseData 编辑保存图片成功的响应数据
type PictureEditResponseData struct {
	// 保存后的图片ID
	ID uint `json:"id" type:"integer" validate:"required" example:"12" title:"图片ID"`
	// 保存后的图片路径
	Path string `json:"path" type:"string" validate:"required" example:"1000/photo.jpg" title:"图片路径"`
}

// PictureStatsResponseData 获取统计图片的响应数据
type PictureStatsResponseData struct {
	// 统计所有图片的总数
	Total int64 `json:"total" type:"integer" validate:"required" title:"所有图片总数" example:"100"`
	// 统计收藏图片的总数
	Starred int64 `json:"starred" type:"integer" validate:"required" title:"收藏图片总数" example:"20"`
	// 统计最近上传图片的总数
	Recent int64 `json:"recent" type:"integer" validate:"required" title:"最近上传图片总数" example:"5"`
	// 统计回收站图片的总数
	Trash int64 `json:"trash" type:"integer" validate:"required" title:"回收站图片总数" example:"12"`
}

// PictureTrashItem 获取回收站图片的数据
//
// 字段与 PictureIndexItem 一致（JSON 是平铺的），额外多一个 deleted_at。
// 这里不复用嵌入语法：tygo 会把匿名嵌入生成成嵌套字段 `PictureIndexItem: {...}`，
// 和真实 JSON 对不上。
type PictureTrashItem struct {
	// 图片ID
	ID uint `json:"id" type:"integer" validate:"required" example:"1" title:"图片ID"`
	// 图片地址
	FileUrl string `json:"file_url" type:"string" validate:"required" example:"/app/pichub/api/pictures/1/file" title:"图片地址"`
	// 缩略图地址
	ThumbUrl string `json:"thumb_url" type:"string" validate:"required" example:"/app/pichub/api/pictures/1/thumbnail" title:"缩略图地址"`
	// 图片标题
	Title string `json:"title" type:"string" validate:"required" example:"证件照" title:"图片标题"`
	// 图片大小，单位：字节（B）
	Size uint `json:"size" type:"integer" validate:"required" example:"1578" title:"图片大小"`
	// 日期，形如 2026-08-08
	Date string `json:"date" type:"string" format:"date" validate:"required" example:"2026-08-08" title:"日期"`
	// 图片类型
	// 	* 1 - jpg
	// 	* 2 - png
	// 	* 3 - fig
	// 	* 4 - webp
	// 	* 5 - bmp
	Type uint8 `json:"type" type:"integer" validate:"required" enums:"1,2,3,4,5" example:"1" title:"图片类型"`
	// 是否已收藏
	Starred bool `json:"starred" type:"boolean" validate:"required" title:"是否已收藏"`
	// 所属目录ID
	FolderID uint `json:"folder_id" type:"integer" validate:"required" example:"1" title:"所属目录ID"`
	// 标签名称列表
	Tags []string `json:"tags" type:"array" validate:"required" example:"证件,合影" title:"标签"`
	// 删除时间
	DeletedAt carbon.Date `json:"deleted_at" type:"string" format:"date" validate:"required" swaggertype:"string" example:"2026-08-08" title:"删除时间"`
}

// OkPictureTrashItemResponse 获取回收站图片的响应数据
type OkPictureTrashItemResponse struct {
	// 响应消息
	Msg string `json:"msg" validate:"required" title:"响应消息" description:"操作成功响应信息" example:"操作成功"`
	// 响应数据
	Data []PictureTrashItem `json:"data" validate:"required" title:"响应数据" description:"响应数据"`
}

// PictureDeleteTrashResponseData 清空回收站图片的响应数据
type PictureDeleteTrashResponseData struct {
	// 清空回收站图片的总数
	Count int `json:"count" type:"integer" validate:"required" title:"清空数量" example:"45"`
}

// PictureToggleStarResponseData 切换收藏状态的响应数据
type PictureToggleStarResponseData struct {
	// 切换后的收藏状态
	Starred bool `json:"starred" type:"boolean" validate:"required" title:"切换成的收藏状态" example:"true"`
}

// PictureUpdateRequest 修改图片的请求参数
type PictureUpdateRequest struct {
	// 要修改的图片ID
	ID uint `json:"id" type:"integer" validate:"required" title:"要修改的图片ID" example:"1"`
	// 图片标题
	Title string `json:"title" type:"string" validate:"required" title:"图片标题" example:"证件照" maximum:"100"`
	// 所属文件夹ID
	FolderID uint `json:"folder_id" type:"integer" validate:"required" title:"所属文件夹ID" example:"1"`
	// 图片标签ID
	TagIDs []uint `json:"tag_ids" type:"array" title:"图片标签ID" example:"1,2"`
}

// PictureBatchRequest 批量操作图片的请求参数
type PictureBatchRequest struct {
	// 要批量操作的图片ID，至少 1 个
	IDs []uint `json:"ids" type:"array" validate:"required" title:"图片ID列表" example:"1,2,3"`
}

// PictureBatchMoveRequest 批量移动图片的请求参数
type PictureBatchMoveRequest struct {
	// 要移动的图片ID，至少 1 个
	IDs []uint `json:"ids" type:"array" validate:"required" title:"图片ID列表" example:"1,2,3"`
	// 目标目录ID
	FolderID uint `json:"folder_id" type:"integer" validate:"required" title:"目标目录ID" example:"5"`
}

// PictureBatchResponseData 批量操作成功的响应数据
type PictureBatchResponseData struct {
	// 操作成功的图片数量
	Count int `json:"count" type:"integer" validate:"required" title:"操作成功的图片数量" example:"3"`
}
