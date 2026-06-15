package controllers

import (
	"fmt"
	"path/filepath"
	"strings"

	"pichub/app/facades"
	"pichub/app/http/response"
	"pichub/app/models"
	"pichub/app/utils"

	"github.com/goravel/framework/contracts/http"
	"github.com/goravel/framework/support/carbon"
	"github.com/goravel/framework/validation"
)

type PictureController struct {
	// Dependent services
}

func NewPictureController() *PictureController {
	return &PictureController{
		// Inject services
	}
}

// 查看图片列表
func (r *PictureController) Index(ctx http.Context) http.Response {
	// 排序
	sortBy := ctx.Request().Query("sort_by", "date")
	sortOrder := ctx.Request().Query("sort_order", "desc")
	var orderClause string
	switch sortBy {
	case "name":
		if sortOrder == "asc" {
			orderClause = "title ASC"
		} else {
			orderClause = "title DESC"
		}
	case "size":
		if sortOrder == "asc" {
			orderClause = "size ASC"
		} else {
			orderClause = "size DESC"
		}
	default: // date
		if sortOrder == "asc" {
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
	if raw := ctx.Request().Query("tag_ids", ""); raw != "" {
		var tagIds []uint
		for _, s := range strings.Split(raw, ",") {
			var id uint
			if _, err := fmt.Sscanf(strings.TrimSpace(s), "%d", &id); err == nil && id > 0 {
				tagIds = append(tagIds, id)
			}
		}
		if len(tagIds) > 0 {
			query = query.Where("id IN (SELECT picture_id FROM picture_tag WHERE tag_id IN ?)", tagIds)
		}
	}

	// 分页
	page := ctx.Request().QueryInt("page", 1)
	perPage := ctx.Request().QueryInt("per_page", 100)
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 500 {
		perPage = 100
	}

	// 总数
	total, _ := query.Model(&models.Picture{}).Count()

	var pictures []models.Picture
	if err := query.With("Tags").Offset((page - 1) * perPage).Limit(perPage).Find(&pictures); err != nil {
		return response.InternalServerError(ctx, "获取图片列表失败", "E1", err)
	}

	type item struct {
		ID         uint     `json:"id"`
		FileUrl    string   `json:"fileUrl"`
		ThumbUrl   string   `json:"thumbUrl"`
		Title      string   `json:"title"`
		Size       uint     `json:"size"`
		Date       string   `json:"date"`
		Type       uint8    `json:"type"`
		TypeName   string   `json:"typeName"`
		Starred    bool     `json:"starred"`
		FolderId   uint     `json:"folderId"`
		FolderName string   `json:"folderName"`
		Tags       []string `json:"tags"`
	}

	// 收集所有目录名
	folderNames := map[uint]string{}
	var allFolders []models.Folder
	if err := facades.Orm().Query().Find(&allFolders); err == nil {
		for _, f := range allFolders {
			folderNames[f.ID] = f.Name
		}
	}

	items := make([]item, 0, len(pictures))
	for _, p := range pictures {
		tagNames := make([]string, len(p.Tags))
		for i, t := range p.Tags {
			tagNames[i] = t.Name
		}
		items = append(items, item{
			ID:         p.ID,
			FileUrl:    fmt.Sprintf("/app/pichub/api/pictures/%d/file", p.ID),
			ThumbUrl:   fmt.Sprintf("/app/pichub/api/pictures/%d/thumbnail", p.ID),
			Title:      p.Title,
			Size:       p.Size,
			Date:       p.Date.String(),
			Type:       uint8(p.Type),
			TypeName:   p.Type.String(),
			Starred:    p.Starred,
			FolderId:   p.FolderId,
			FolderName: folderNames[p.FolderId],
			Tags:       tagNames,
		})
	}

	return response.Ok(ctx, "获取成功", http.Json{
		"items":    items,
		"total":    total,
		"page":     page,
		"per_page": perPage,
	})
}

// 查看图片原文件
func (r *PictureController) File(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var picture models.Picture
	if err := facades.Orm().Query().Where("id", id).WithTrashed().First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	path := facades.Storage().Disk("pictures").Path(picture.Src)
	return ctx.Response().File(path)
}

// 查看图片缩略图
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

// 切换收藏状态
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

	return response.Ok(ctx, "操作成功", http.Json{"starred": picture.Starred})
}

// Update 编辑图片信息
func (r *PictureController) Update(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var picture models.Picture
	if err := facades.Orm().Query().Where("id", id).First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	validator, err := ctx.Request().Validate(map[string]string{
		"title":     "required|string|max_len:100",
		"folder_id": "required|uint",
		"tag_ids":   "array",
	}, validation.Filters(map[string]string{
		"folder_id": "uint",
	}))
	if err != nil {
		return response.InternalServerError(ctx, "验证器创建失败", "E1", err)
	}
	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var params struct {
		Title    string `json:"title" form:"title"`
		FolderId uint   `json:"folder_id" form:"folder_id"`
		TagIds   []uint `json:"tag_ids" form:"tag_ids"`
	}
	if err := validator.Bind(&params); err != nil {
		return response.InternalServerError(ctx, "参数绑定失败", "E2", err)
	}

	picture.Title = params.Title
	picture.FolderId = params.FolderId

	if _, err := facades.Orm().Query().Model(&picture).Where("id", id).Update(picture); err != nil {
		return response.InternalServerError(ctx, "更新失败", "E1", err)
	}

	// 同步标签
	var tags []models.Tag
	if err := facades.Orm().Query().Where("id", params.TagIds).Find(&tags); err == nil {
		_ = facades.Orm().Query().Model(&picture).Association("Tags").Replace(tags)
	}

	return response.Ok(ctx, "更新成功", nil)
}

// Destroy 删除图片（软删除，移入回收站）
func (r *PictureController) Destroy(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var picture models.Picture
	if err := facades.Orm().Query().Where("id", id).First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	if _, err := facades.Orm().Query().Where("id", id).Delete(&picture); err != nil {
		return response.InternalServerError(ctx, "删除失败", "E1", err)
	}

	return response.Ok(ctx, "删除成功", nil)
}

// Trash 查看回收站中的图片
func (r *PictureController) Trash(ctx http.Context) http.Response {
	var pictures []models.Picture
	if err := facades.Orm().Query().WithTrashed().Where("deleted_at IS NOT NULL").With("Tags").OrderByDesc("deleted_at").Find(&pictures); err != nil {
		return response.InternalServerError(ctx, "获取回收站列表失败", "E1", err)
	}

	type item struct {
		ID         uint     `json:"id"`
		FileUrl    string   `json:"fileUrl"`
		ThumbUrl   string   `json:"thumbUrl"`
		Title      string   `json:"title"`
		Size       uint     `json:"size"`
		Date       string   `json:"date"`
		Type       uint8    `json:"type"`
		TypeName   string   `json:"typeName"`
		Starred    bool     `json:"starred"`
		FolderId   uint     `json:"folderId"`
		FolderName string   `json:"folderName"`
		Tags       []string `json:"tags"`
		DeletedAt  string   `json:"deletedAt"`
	}

	folderNames := map[uint]string{}
	var allFolders []models.Folder
	if err := facades.Orm().Query().Find(&allFolders); err == nil {
		for _, f := range allFolders {
			folderNames[f.ID] = f.Name
		}
	}

	items := make([]item, 0, len(pictures))
	for _, p := range pictures {
		deletedAt := ""
		if p.DeletedAt.Valid {
			deletedAt = p.DeletedAt.Time.Format("2006-01-02 15:04:05")
		}
		tagNames := make([]string, len(p.Tags))
		for i, t := range p.Tags {
			tagNames[i] = t.Name
		}
		items = append(items, item{
			ID:         p.ID,
			FileUrl:    fmt.Sprintf("/api/pictures/%d/file", p.ID),
			ThumbUrl:   fmt.Sprintf("/api/pictures/%d/thumbnail", p.ID),
			Title:      p.Title,
			Size:       p.Size,
			Date:       p.Date.String(),
			Type:       uint8(p.Type),
			TypeName:   p.Type.String(),
			Starred:    p.Starred,
			FolderId:   p.FolderId,
			FolderName: folderNames[p.FolderId],
			Tags:       tagNames,
			DeletedAt:  deletedAt,
		})
	}

	return response.Ok(ctx, "获取成功", items)
}

// Restore 从回收站恢复图片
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

	return response.Ok(ctx, "恢复成功", nil)
}

// ForceDelete 彻底删除单张图片（含文件）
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

	return response.Ok(ctx, "已彻底删除", nil)
}

// EmptyTrash 清空回收站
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

	return response.Ok(ctx, "回收站已清空", http.Json{"count": len(ids)})
}

// Stats 统计数量
func (r *PictureController) Stats(ctx http.Context) http.Response {
	total, _ := facades.Orm().Query().Model(&models.Picture{}).Count()
	starred, _ := facades.Orm().Query().Model(&models.Picture{}).Where("starred", true).Count()
	recent, _ := facades.Orm().Query().Model(&models.Picture{}).Where("created_at > ?", carbon.Now().SubDays(7)).Count()
	trash, _ := facades.Orm().Query().Model(&models.Picture{}).WithTrashed().Where("deleted_at IS NOT NULL").Count()

	return response.Ok(ctx, "获取成功", http.Json{
		"total":   total,
		"starred": starred,
		"recent":  recent,
		"trash":   trash,
	})
}

// 上传图片
func (r *PictureController) Store(ctx http.Context) http.Response {
	// 从请求中获取上传的图片文件
	file, err := ctx.Request().File("image")
	if err != nil {
		return response.InternalServerError(ctx, "上传图片失败", "E1", err)
	} else if file == nil {
		return response.BadRequest(ctx, "请选择图片", nil)
	}

	// 校验表单字段
	validator, err := ctx.Request().Validate(map[string]string{
		"title":     "required|string|max_len:100",
		"folder_id": "required|uint",
	}, validation.Filters(map[string]string{
		"parent_id": "uint",
	}))
	if err != nil {
		return response.InternalServerError(ctx, "验证器创建失败", "E1", err)
	}
	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var params struct {
		Title    string `json:"title" form:"title"`
		FolderId uint   `json:"folder_id" form:"folder_id"`
	}

	if err := validator.Bind(&params); err != nil {
		return response.InternalServerError(ctx, "验证器创建失败", "E1", err)
	}

	// 解析 tag_ids（逗号分隔）
	var tagIds []uint
	if raw := ctx.Request().Input("tag_ids"); raw != "" {
		for _, s := range strings.Split(raw, ",") {
			var id uint
			if _, err := fmt.Sscanf(strings.TrimSpace(s), "%d", &id); err == nil && id > 0 {
				tagIds = append(tagIds, id)
			}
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

		thumbName := nameWithoutExt + "_thumb.jpg"
		if thumbData != nil {
			if err := storage.Put(thumbName, string(thumbData)); err != nil {
				return response.InternalServerError(ctx, "保存缩略图失败", "E1", err)
			}
			thumbPath = thumbName
		}
	}

	// 校验图片类型
	picType := models.PictureTypeFromExt(ext)
	if picType == 0 {
		return response.BadRequest(ctx, "不支持的图片格式，仅支持 JPG/PNG/GIF/WebP/BMP", nil)
	}

	// 保存图片记录到数据库
	picture := models.Picture{
		Src:          savedPath,
		Title:        params.Title,
		FolderId:     params.FolderId,
		Size:         uint(fileSize),
		ThumbnailSrc: thumbPath,
		Date:         carbon.Date{Carbon: carbon.Now()},
		Type:         picType,
	}
	if err := facades.Orm().Query().Create(&picture); err != nil {
		return response.InternalServerError(ctx, "保存图片记录失败", "E1", err)
	}

	// 关联标签
	if len(tagIds) > 0 {
		var tags []models.Tag
		if err := facades.Orm().Query().Where("id", tagIds).Find(&tags); err == nil {
			_ = facades.Orm().Query().Model(&picture).Association("Tags").Append(tags)
		}
	}

	success = true
	return response.Ok(ctx, "保存图片成功", http.Json{
		"path": savedPath,
	})
}

// collectDescendantIds 递归收集目录及其所有后代目录的 ID
func collectDescendantIds(folders []models.Folder, parentId uint) []uint {
	ids := []uint{parentId}
	children := make(map[uint][]uint)
	for _, f := range folders {
		children[f.ParentId] = append(children[f.ParentId], f.ID)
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
