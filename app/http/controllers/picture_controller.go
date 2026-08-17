package controllers

import (
	"fmt"
	"path/filepath"
	"pichub/app/facades"
	"pichub/app/http/dto"
	"pichub/app/http/response"
	"pichub/app/models"
	"pichub/app/utils"
	"strconv"
	"strings"

	"github.com/goravel/framework/contracts/http"
	"github.com/goravel/framework/support/carbon"
)

type PictureController struct {
	// Dependent services
}

func NewPictureController() *PictureController {
	return &PictureController{
		// Inject services
	}
}

// @Title 获取图片列表
//
// @Description 获取当前用户上传的图列表
//
// @Param page query uint true "页数" "1"
//
// @Param limit query uint true "每页显示数" "100"
//
// @Param sort_by query string true "排序字段" "name"
//
// @Param sort_order query string true "排序方式" "asc"
//
// @Param starred query bool false "是否已收藏" "true"
//
// @Param folder_id query uint false "目录ID，会获取到此目录ID及其所有下级目录的全部图片" "1"
//
// @Param within_days query uint false "查看最近几天添加的图片" "7"
//
// @Param search query string false "关键字搜索" "证件照"
//
// @Param tag_ids query slice false "标签ID" "[1,2]"
//
// @Success 200 object dto.OkResponse[PictureIndexResponseData] "成功响应"
//
// @Failure 400 object dto.BadRequestResponse "参数错误"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures [GET]
func (r *PictureController) Index(ctx http.Context) http.Response {
	validator, err := ctx.Request().Validate(map[string]any{
		"page":        "required|uint|min:1",
		"limit":       "required|uint|min:10",
		"sort_by":     "required|in:name,size,date",
		"sort_order":  "required|in:asc,desc",
		"starred":     "bool",
		"folder_id":   "uint",
		"within_days": "uint",
		"search":      "string",
		"tag_ids":     "string",
	})
	if err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E1", err)
	}

	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var req dto.PictureIndexRequest
	if err := validator.Bind(&req); err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E2", err)
	}

	var orderClause string
	switch req.SortBy {
	case "name":
		if req.SortOrder == "asc" {
			orderClause = "title ASC"
		} else {
			orderClause = "title DESC"
		}
	case "size":
		if req.SortOrder == "asc" {
			orderClause = "size ASC"
		} else {
			orderClause = "size DESC"
		}
	default: // date
		if req.SortOrder == "asc" {
			orderClause = "created_at ASC"
		} else {
			orderClause = "created_at DESC"
		}
	}
	query := facades.Orm().Query().Order(orderClause)

	// 按收藏筛选
	if ctx.Request().Query("starred") == "1" {
		query = query.Where("starred", true)
	}

	// 按目录筛选（含子目录）
	if folderId := ctx.Request().QueryInt("folder_id", 0); folderId > 0 {
		var allFolders []models.Folder
		if err := facades.Orm().Query().Find(&allFolders); err == nil {
			ids := collectDescendantIds(allFolders, uint(folderId))
			query = query.Where("folder_id", ids)
		}
	}

	// 时间范围筛选
	if days := ctx.Request().QueryInt("within_days", 0); days > 0 {
		query = query.Where("created_at > ?", carbon.Now().SubDays(days))
	}

	// 文件名模糊搜索
	if search := strings.TrimSpace(ctx.Request().Query("search", "")); search != "" {
		query = query.Where("title LIKE ?", "%"+search+"%")
	}

	// 按标签筛选
	if len(req.TagIDs) > 0 {
		var tagIDs []uint
		if req.TagIDs != "" {
			for s := range strings.SplitSeq(req.TagIDs, ",") {
				id, err := strconv.ParseUint(strings.TrimSpace(s), 10, 0)
				if err != nil || id == 0 {
					continue
				}
				tagIDs = append(tagIDs, uint(id))
			}
		}
		if len(tagIDs) > 0 {
			query = query.Where("id IN (SELECT picture_id FROM picture_tag WHERE tag_id IN ?)", tagIDs)
		}
	}

	var pictures []models.Picture
	var total int64
	if err := query.With("Tags").Paginate(int(req.Page), int(req.Limit), &pictures, &total); err != nil {
		return response.InternalServerError(ctx, "获取图片列表失败", "E1", err)
	}

	items := make([]dto.PictureIndexItem, 0, len(pictures))
	for _, p := range pictures {
		tagNames := make([]string, len(p.Tags))
		for i, t := range p.Tags {
			tagNames[i] = t.Name
		}

		items = append(items, dto.PictureIndexItem{
			ID:       p.ID,
			FileUrl:  fmt.Sprintf("/app/pichub/api/pictures/%d/file", p.ID),
			ThumbUrl: fmt.Sprintf("/app/pichub/api/pictures/%d/thumbnail", p.ID),
			Title:    p.Title,
			Size:     p.Size,
			Date:     p.Date.String(),
			Type:     uint8(p.Type),
			Starred:  p.Starred,
			FolderID: p.FolderID,
			Tags:     tagNames,
		})
	}

	return response.Ok(ctx, "获取成功", dto.PictureIndexResponseData{
		Total: total,
		Items: items,
		Page:  req.Page,
	})
}

// @Title 获取图片
//
// @Description 获取图片
//
// @Param id path int true "图片ID" "1"
//
// @Success 200 string string "图片二进制"
//
// @Failure 400 object dto.BadRequestResponse "参数错误"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures/{id}/file [GET]
func (r *PictureController) File(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var picture models.Picture
	if err := facades.Orm().Query().Where("id", id).WithTrashed().First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	path := facades.Storage().Disk("pictures").Path(picture.Src)
	return ctx.Response().File(path)
}

// @Title 获取缩略图
//
// @Description 获取缩略图
//
// @Param id path int true "缩略图ID" "1"
//
// @Success 200 string string "缩略图二进制"
//
// @Failure 400 object dto.BadRequestResponse "参数错误"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures/{id}/thumbnail [GET]
func (r *PictureController) Thumbnail(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var picture models.Picture
	if err := facades.Orm().Query().Where("id", id).WithTrashed().First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	disk := facades.Storage().Disk("pictures")
	target := picture.ThumbnailSrc
	if target == "" {
		target = picture.Src
	}
	return ctx.Response().File(disk.Path(target))
}

// @Title 添加图片
//
// @Description 添加图片
//
// @Param image form string true "上传的图片"
//
// @Param title form string true "图片标题" "证件照"
//
// @Param folder_id form uint true "所属文件夹ID" "1"
//
// @Param tag_ids form string false "关联的标签ID" "[1,2]"
//
// @Success 200 object dto.OkResponse[interface{}] "成功响应"
//
// @Failure 400 object dto.BadRequestResponse "参数错误"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures [POST]
func (r *PictureController) Store(ctx http.Context) http.Response {
	validator, err := ctx.Request().Validate(map[string]any{
		"image":     "required|file|mimetypes:image/jpeg,image/png,image/gif,image/webp,image/bmp",
		"title":     "required|string|max:100",
		"folder_id": "required|uint|min:1",
		"tag_ids":   "string",
	})
	if err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E1", err)
	}

	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var req dto.PictureStoreRequest
	if err := validator.Bind(&req); err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E2", err)
	}

	// 从请求中获取上传的图片文件
	file, err := ctx.Request().File("image")
	if err != nil {
		return response.InternalServerError(ctx, "上传图片失败", "E1", err)
	} else if file == nil {
		return response.BadRequest(ctx, "请选择图片", nil)
	}

	// 解析 tag_ids（逗号分隔）
	var tagIDs []uint
	if req.TagIDs != "" {
		for s := range strings.SplitSeq(req.TagIDs, ",") {
			id, err := strconv.ParseUint(strings.TrimSpace(s), 10, 0)
			if err != nil || id == 0 {
				continue
			}
			tagIDs = append(tagIDs, uint(id))
		}
	}

	// 解析原始文件名，分离名称和扩展名
	originalName := file.GetClientOriginalName()
	ext := filepath.Ext(originalName)
	nameWithoutExt := strings.TrimSuffix(originalName, ext)

	// 若文件名已存在，则依次追加 (1)、(2)…… 直到不重复
	storage := facades.Storage().Disk("pictures")
	fileName := originalName
	counter := 1
	for storage.Exists(fileName) {
		fileName = fmt.Sprintf("%s(%d)%s", nameWithoutExt, counter, ext)
		counter++
	}

	// 保存图片到 pictures 磁盘
	savedPath, err := storage.PutFileAs("", file, fileName)
	if err != nil {
		return response.InternalServerError(ctx, "保存图片失败", "E1", err)
	}

	// 记录已成功的路径，后续任意步骤失败则清理
	var thumbPath string
	success := false
	defer func() {
		if !success {
			if err := storage.Delete(savedPath); err != nil {
				facades.Log().Error("删除图片失败", err)
			}
			if thumbPath != "" && thumbPath != savedPath {
				if err := storage.Delete(thumbPath); err != nil {
					facades.Log().Error("删除缩略图失败", err)
				}
			}
		}
	}()

	// 获取图片文件大小
	fileSize, err := file.Size()
	if err != nil {
		return response.InternalServerError(ctx, "读取图片大小失败", "E1", err)
	}

	// 小于 10KB 的图片直接使用原图作为缩略图，不再压缩
	if fileSize < 10*1024 {
		thumbPath = savedPath
	} else {
		thumbData, err := utils.GenerateThumbnail(file.File(), 200)
		if err != nil {
			return response.InternalServerError(ctx, "生成缩略图失败", "E1", err)
		}

		if thumbData != nil {
			if counter > 1 {
				thumbPath = fmt.Sprintf("%s(%d)_thumb.jpg", nameWithoutExt, counter-1)
			} else {
				thumbPath = fmt.Sprintf("%s_thumb.jpg", nameWithoutExt)
			}

			if err := storage.Put(thumbPath, string(thumbData)); err != nil {
				return response.InternalServerError(ctx, "保存缩略图失败", "E1", err)
			}
		}
	}

	// 校验图片类型
	picType := models.PictureTypeFromExt(ext)
	if picType == 0 {
		return response.BadRequest(ctx, "不支持的图片格式，仅支持 JPG/PNG/GIF/WebP/BMP", nil)
	}

	userID := ctx.Value(models.UserID).(uint)

	// 保存图片记录到数据库
	picture := models.Picture{
		UserID:       userID,
		Src:          savedPath,
		Title:        req.Title,
		FolderID:     req.FolderID,
		Size:         uint(fileSize),
		ThumbnailSrc: thumbPath,
		Date:         carbon.Date{Carbon: carbon.Now()},
		Type:         picType,
	}
	if err := facades.Orm().Query().Create(&picture); err != nil {
		return response.InternalServerError(ctx, "保存图片记录失败", "E1", err)
	}

	// 关联标签
	if len(tagIDs) > 0 {
		var tags []models.Tag
		if err := facades.Orm().Query().Where("id", tagIDs).Find(&tags); err == nil {
			_ = facades.Orm().Query().Model(&picture).Association("Tags").Append(tags)
		}
	}

	success = true
	return response.Ok(ctx, "保存图片成功", http.Json{
		"path": savedPath,
	})
}

// @Title 图片统计
//
// @Description 获取图片统计
//
// @Success 200 object dto.OkResponse[PictureStatsResponseData] "成功响应"
//
// @Failure 400 object dto.BadRequestResponse "参数错误"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures/stats [GET]
func (r *PictureController) Stats(ctx http.Context) http.Response {
	var total, starred, recent, trash int64
	var err error

	if total, err = facades.Orm().Query().Model(&models.Picture{}).Count(); err != nil {
		return response.InternalServerError(ctx, "统计所有图片的总数失败", "E1", err)
	}

	if starred, err = facades.Orm().Query().Model(&models.Picture{}).
		Where("starred", true).
		Count(); err != nil {
		return response.InternalServerError(ctx, "统计收藏图片的总数失败", "E1", err)
	}

	if recent, err = facades.Orm().Query().Model(&models.Picture{}).
		Where("created_at > ?", carbon.Now().SubDays(7)).
		Count(); err != nil {
		return response.InternalServerError(ctx, "统计最近上传图片的总数失败", "E1", err)
	}

	if trash, err = facades.Orm().Query().Model(&models.Picture{}).
		WithTrashed().
		Where("deleted_at IS NOT NULL").
		Count(); err != nil {
		return response.InternalServerError(ctx, "统计回收站图片的总数失败", "E1", err)
	}

	return response.Ok(ctx, "获取成功", dto.PictureStatsResponseData{
		Total:   total,
		Starred: starred,
		Recent:  recent,
		Trash:   trash,
	})
}

// @Title 获取回收站中的图片
//
// @Description 获取回收站中的图片
//
// @Success 200 object dto.OkPictureTrashItemResponse "成功响应"
//
// @Failure 400 object dto.BadRequestResponse "参数错误"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures/trash [GET]
func (r *PictureController) Trash(ctx http.Context) http.Response {
	var pictures []models.Picture
	if err := facades.Orm().Query().WithTrashed().
		Where("deleted_at IS NOT NULL").
		With("Tags").
		OrderByDesc("deleted_at").
		Find(&pictures); err != nil {
		return response.InternalServerError(ctx, "获取回收站列表失败", "E1", err)
	}

	items := make([]dto.PictureTrashItem, 0, len(pictures))
	for _, p := range pictures {
		tagNames := make([]string, len(p.Tags))
		for i, t := range p.Tags {
			tagNames[i] = t.Name
		}

		items = append(items, dto.PictureTrashItem{
			PictureIndexItem: dto.PictureIndexItem{
				ID:       p.ID,
				FileUrl:  fmt.Sprintf("/app/pichub/api/pictures/%d/file", p.ID),
				ThumbUrl: fmt.Sprintf("/app/pichub/api/pictures/%d/thumbnail", p.ID),
				Title:    p.Title,
				Size:     p.Size,
				Date:     p.Date.String(),
				Type:     uint8(p.Type),
				Starred:  p.Starred,
				FolderID: p.FolderID,
				Tags:     tagNames,
			},
			DeletedAt: carbon.Date{Carbon: carbon.FromStdTime(p.DeletedAt.Time)},
		})
	}

	return response.Ok(ctx, "获取成功", items)
}

// @Title 切换收藏状态
//
// @Description 切换收藏状态
//
// @Param id path int true "图片ID" "1"
//
// @Success 200 object dto.OkResponse[PictureToggleStarResponseData] "成功响应"
//
// @Failure 400 object dto.BadRequestResponse "参数错误"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures/{id}/star [PUT]
func (r *PictureController) ToggleStar(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var picture models.Picture
	if err := facades.Orm().Query().Where("id", id).First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	picture.Starred = !picture.Starred
	if _, err := facades.Orm().Query().Model(&models.Picture{}).Where("id", id).Update("starred", picture.Starred); err != nil {
		return response.InternalServerError(ctx, "操作失败", "E1", err)
	}

	return response.Ok(ctx, "操作成功", dto.PictureToggleStarResponseData{
		Starred: picture.Starred,
	})
}

// @Title 清空回收站图片
//
// @Description 清空回收站图片
//
// @Success 200 object dto.OkResponse[PictureDeleteTrashResponseData] "成功响应"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures/trash [DELETE]
func (r *PictureController) EmptyTrash(ctx http.Context) http.Response {
	var pictures []models.Picture
	if err := facades.Orm().Query().WithTrashed().Where("deleted_at IS NOT NULL").Find(&pictures); err != nil {
		return response.InternalServerError(ctx, "获取回收站列表失败", "E1", err)
	}

	disk := facades.Storage().Disk("pictures")
	ids := make([]any, 0, len(pictures))
	for _, p := range pictures {
		ids = append(ids, p.ID)
		if p.Src != "" {
			_ = disk.Delete(p.Src)
		}
		if p.ThumbnailSrc != "" && p.ThumbnailSrc != p.Src {
			_ = disk.Delete(p.ThumbnailSrc)
		}
	}

	if len(ids) > 0 {
		if _, err := facades.Orm().Query().WithTrashed().WhereIn("id", ids).ForceDelete(&models.Picture{}); err != nil {
			return response.InternalServerError(ctx, "清空回收站失败", "E1", err)
		}
	}

	return response.Ok(ctx, "回收站已清空", dto.PictureDeleteTrashResponseData{
		Count: len(ids),
	})
}

// @Title 删除图片
//
// @Description 删除图片
//
// @Param id path int true "图片ID" "1"
//
// @Success 200 object dto.OkResponse[interface{}] "成功响应"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures/{id} [DELETE]
func (r *PictureController) Destroy(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var picture models.Picture
	if err := facades.Orm().Query().Where("id", id).First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	if _, err := facades.Orm().Query().Where("id", id).Delete(&picture); err != nil {
		return response.InternalServerError(ctx, "删除失败", "E1", err)
	}

	return response.Ok[any](ctx, "删除成功", http.Json{})
}

// @Title 彻底删除图片
//
// @Description 彻底删除图片
//
// @Param id path int true "图片ID" "1"
//
// @Success 200 object dto.OkResponse[interface{}] "成功响应"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures/{id}/force [DELETE]
func (r *PictureController) ForceDelete(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var picture models.Picture
	if err := facades.Orm().Query().WithTrashed().Where("id", id).First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}
	if !picture.DeletedAt.Valid {
		return response.BadRequest(ctx, "图片不在回收站中", nil)
	}

	// 删除文件
	disk := facades.Storage().Disk("pictures")
	if picture.Src != "" {
		_ = disk.Delete(picture.Src)
	}
	if picture.ThumbnailSrc != "" && picture.ThumbnailSrc != picture.Src {
		_ = disk.Delete(picture.ThumbnailSrc)
	}

	// 硬删除数据库记录
	if _, err := facades.Orm().Query().WithTrashed().Where("id", id).ForceDelete(&picture); err != nil {
		return response.InternalServerError(ctx, "彻底删除失败", "E1", err)
	}

	return response.Ok[any](ctx, "已彻底删除", http.Json{})
}

// @Title 从回收站恢复图片
//
// @Description 从回收站恢复图片
//
// @Param id path int true "图片ID" "1"
//
// @Success 200 object dto.OkResponse[interface{}] "成功响应"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures/{id}/restore [PUT]
func (r *PictureController) Restore(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var picture models.Picture
	if err := facades.Orm().Query().WithTrashed().Where("id", id).First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}
	if !picture.DeletedAt.Valid {
		return response.BadRequest(ctx, "图片不在回收站中", nil)
	}

	if _, err := facades.Orm().Query().Model(&picture).WithTrashed().Restore(); err != nil {
		return response.InternalServerError(ctx, "恢复失败", "E1", err)
	}

	return response.Ok[any](ctx, "恢复成功", http.Json{})
}

// @Title 修改图片信息
//
// @Description 修改图片信息
//
// @Param id path int true "图片ID" "1"
//
// @Param picture body dto.PictureUpdateRequest true "修改图片信息的请求" "{\"title\":\"证件照\", \"folder_id\":\"1\", \"tag_ids\":[1,2]}"
//
// @Success 200 object dto.OkResponse[interface{}] "成功响应"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 图片
//
// @Route /pictures/{id} [PUT]
func (r *PictureController) Update(ctx http.Context) http.Response {
	validator, err := ctx.Request().Validate(map[string]any{
		"id":        "required|uint|min:1",
		"title":     "required|string|max:100",
		"folder_id": "required|uint|min:1",
		"tag_ids":   "array",
		"tag_ids.*": "uint",
	})
	if err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E1", err)
	}

	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var req dto.PictureUpdateRequest
	if err := validator.Bind(&req); err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E2", err)
	}

	uid := ctx.Value(models.UserID)

	var picture models.Picture
	if err := facades.Orm().Query().Where("id", req.ID).
		Where("user_id", uid).
		First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	picture.Title = req.Title
	picture.FolderID = req.FolderID

	if _, err := facades.Orm().Query().Model(&picture).
		Where("id", req.ID).
		Update(picture); err != nil {
		return response.InternalServerError(ctx, "更新失败", "E1", err)
	}

	// 同步标签
	if len(req.TagIDs) > 0 {
		var tags []models.Tag
		if err := facades.Orm().Query().Where("id", req.TagIDs).Find(&tags); err == nil {
			// 这个replace有问题，换个方法
			// _ = facades.Orm().Query().Model(&picture).Association("Tags").Replace(tags)
			_ = facades.Orm().Query().Model(&picture).Association("Tags").Clear()
			_ = facades.Orm().Query().Model(&picture).Association("Tags").Append(tags)
		}
	} else {
		_ = facades.Orm().Query().Model(&picture).Association("Tags").Clear()
	}

	return response.Ok[any](ctx, "更新成功", http.Json{})
}

// collectDescendantIds 递归收集目录及其所有后代目录的 ID
func collectDescendantIds(folders []models.Folder, parentId uint) []uint {
	ids := []uint{parentId}
	children := make(map[uint][]uint)
	for _, f := range folders {
		children[f.ParentID] = append(children[f.ParentID], f.ID)
	}

	var walk func(pid uint)
	walk = func(pid uint) {
		for _, cid := range children[pid] {
			ids = append(ids, cid)
			walk(cid)
		}
	}
	walk(parentId)
	return ids
}
