package controllers

import (
	"archive/zip"
	"bytes"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"pichub/app/facades"
	"pichub/app/http/dto"
	"pichub/app/http/response"
	"pichub/app/models"
	"pichub/app/utils"
	"strconv"
	"strings"

	"github.com/goravel/framework/contracts/filesystem"
	"github.com/goravel/framework/contracts/http"
	"github.com/goravel/framework/support/carbon"
	"github.com/goravel/framework/support/collect"
)

type PictureController struct {
	// Dependent services
}

func NewPictureController() *PictureController {
	return &PictureController{
		// Inject services
	}
}

// Index 获取图片列表
//
//	@Summary      获取图片列表
//	@Description  获取当前用户上传的图列表
//	@Tags         图片
//	@Param        page query uint true "页数" example(1)
//	@Param        limit query uint true "每页显示数" example(100)
//	@Param        sort_by query string true "排序字段" example(name)
//	@Param        sort_order query string true "排序方式" example(asc)
//	@Param        starred query bool false "是否已收藏" example(true)
//	@Param        folder_id query uint false "目录ID，只获取该目录下的直属图片（不含子目录）" example(1)
//	@Param        within_days query uint false "查看最近几天添加的图片" example(7)
//	@Param        search query string false "关键字搜索" example(证件照)
//	@Param        tag_ids query string false "标签ID，多个用逗号分隔，如 1,2"
//	@Success 200 {object} dto.OkResponse[dto.PictureIndexResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures [get]
//	@Security     UserIDAuth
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

	uid := ctx.Value(models.UserID)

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
	query := facades.Orm().Query().Where("user_id", uid).Order(orderClause)

	// 按收藏筛选
	if ctx.Request().Query("starred") == "1" {
		query = query.Where("starred", true)
	}

	// 按目录筛选（只取当前目录的直属图片，子目录以目录卡片单独展示）
	if req.FolderID > 0 {
		query = query.Where("folder_id", req.FolderID)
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
		items = append(items, pictureIndexItem(p))
	}

	return response.Ok(ctx, "获取成功", dto.PictureIndexResponseData{
		Total: total,
		Items: items,
		Page:  req.Page,
	})
}

// pictureIndexItem 把图片模型转换为列表项
func pictureIndexItem(p models.Picture) dto.PictureIndexItem {
	tagNames := make([]string, len(p.Tags))
	for i, t := range p.Tags {
		tagNames[i] = t.Name
	}

	return dto.PictureIndexItem{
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
	}
}

// ByPath 按文件路径获取图片
//
//	@Summary      按文件路径获取图片
//	@Description  供飞牛文件打开方式使用：按绝对路径查找图库中的图片，未入库但位于挂载目录内的图片会自动导入。图库外的图片不入库，返回 id 为 0 的只读查看项（file_url 指向 file-by-path）
//	@Tags         图片
//	@Param        path query string true "图片文件的绝对路径" example(/vol1/Photos/example.jpg)
//	@Success 200 {object} dto.OkResponse[dto.PictureIndexItem] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/by-path [get]
//	@Security     UserIDAuth
func (r *PictureController) ByPath(ctx http.Context) http.Response {
	filePath := strings.TrimSpace(ctx.Request().Query("path"))
	if filePath == "" {
		return response.BadRequest(ctx, "缺少图片路径", nil)
	}
	cleanPath := filepath.Clean(filePath)
	if !filepath.IsAbs(cleanPath) {
		return response.BadRequest(ctx, "图片路径必须是绝对路径", nil)
	}

	uid := ctx.Value(models.UserID).(uint)

	var picture models.Picture
	err := facades.Orm().Query().
		Where("user_id", uid).
		Where("src", cleanPath).
		WithTrashed().
		With("Tags").
		FirstOrFail(&picture)
	if err != nil {
		imported, importErr := utils.ImportPictureFile(uid, cleanPath)
		if importErr != nil {
			switch {
			case errors.Is(importErr, utils.ErrPictureFileNotFound):
				return response.NotFound(ctx, "图片文件不存在")
			case errors.Is(importErr, utils.ErrPictureNotInMount):
				// 图库外的图片只读查看，不写入图库
				item, statErr := temporaryPictureIndexItem(cleanPath)
				if statErr != nil {
					return response.NotFound(ctx, "图片文件不存在")
				}
				return response.Ok(ctx, "获取成功", item)
			case errors.Is(importErr, utils.ErrPictureTypeNotSupport):
				return response.BadRequest(ctx, "不支持的图片格式", nil)
			default:
				return response.InternalServerError(ctx, "打开图片失败", "E1", importErr)
			}
		}
		picture = *imported
	}

	return response.Ok(ctx, "获取成功", pictureIndexItem(picture))
}

// temporaryPictureIndexItem 为未入库的图库外图片构造只读查看项（id 为 0）
func temporaryPictureIndexItem(cleanPath string) (dto.PictureIndexItem, error) {
	fi, err := os.Stat(cleanPath)
	if err != nil || fi.IsDir() {
		return dto.PictureIndexItem{}, os.ErrNotExist
	}
	ext := strings.ToLower(filepath.Ext(cleanPath))
	picType := models.PictureTypeFromExt(ext)
	if picType == 0 {
		return dto.PictureIndexItem{}, utils.ErrPictureTypeNotSupport
	}

	fileUrl := "/app/pichub/api/pictures/file-by-path?path=" + url.QueryEscape(cleanPath)
	date := carbon.Date{Carbon: carbon.FromStdTime(fi.ModTime())}
	return dto.PictureIndexItem{
		ID:       0,
		FileUrl:  fileUrl,
		ThumbUrl: fileUrl,
		Title:    strings.TrimSuffix(filepath.Base(cleanPath), ext),
		Size:     uint(fi.Size()),
		Date:     date.String(),
		Type:     uint8(picType),
		Starred:  false,
		FolderID: 0,
		Tags:     []string{},
	}, nil
}

// FileByPath 按路径读取图片文件
//
//	@Summary      按路径读取图片文件
//	@Description  供飞牛文件打开方式只读查看图库外的图片：按绝对路径直接返回图片二进制，不写入图库
//	@Tags         图片
//	@Produce      application/octet-stream
//	@Param        path query string true "图片文件的绝对路径" example(/vol1/Photos/example.jpg)
//	@Success 200 {string} string "图片二进制"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/file-by-path [get]
//	@Security     UserIDAuth
func (r *PictureController) FileByPath(ctx http.Context) http.Response {
	filePath := strings.TrimSpace(ctx.Request().Query("path"))
	if filePath == "" {
		return response.BadRequest(ctx, "缺少图片路径", nil)
	}
	cleanPath := filepath.Clean(filePath)
	if !filepath.IsAbs(cleanPath) {
		return response.BadRequest(ctx, "图片路径必须是绝对路径", nil)
	}
	if models.PictureTypeFromExt(strings.ToLower(filepath.Ext(cleanPath))) == 0 {
		return response.BadRequest(ctx, "不支持的图片格式", nil)
	}
	fi, err := os.Stat(cleanPath)
	if err != nil || fi.IsDir() {
		return response.NotFound(ctx, "图片文件不存在")
	}
	return ctx.Response().File(cleanPath)
}

// File 获取图片
//
//	@Summary      获取图片
//	@Description  获取图片
//	@Tags         图片
//	@Produce      application/octet-stream
//	@Param        id path int true "图片ID" example(1)
//	@Success 200 {string} string "图片二进制"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/{id}/file [get]
//	@Security     UserIDAuth
func (r *PictureController) File(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	uid := ctx.Value(models.UserID)

	var picture models.Picture
	if err := facades.Orm().Query().
		Where("id", id).
		Where("user_id", uid).
		WithTrashed().
		First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	path := picturePath(picture.Src)
	return ctx.Response().File(path)
}

// Thumbnail 获取缩略图
//
//	@Summary      获取缩略图
//	@Description  获取缩略图
//	@Tags         图片
//	@Produce      application/octet-stream
//	@Param        id path int true "缩略图ID" example(1)
//	@Success 200 {string} string "缩略图二进制"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/{id}/thumbnail [get]
//	@Security     UserIDAuth
func (r *PictureController) Thumbnail(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	uid := ctx.Value(models.UserID)
	var picture models.Picture
	if err := facades.Orm().Query().
		Where("user_id", uid).
		Where("id", id).
		WithTrashed().
		First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	target := picture.ThumbnailSrc
	if target == "" {
		target = picture.Src
	}
	// src如果是绝对路径读得有些问题
	return ctx.Response().File(picturePath(target))
}

// Store 添加图片
//
//	@Summary      添加图片
//	@Description  添加图片
//	@Tags         图片
//	@Accept       multipart/form-data
//	@Param        image formData file true "上传的图片"
//	@Param        title formData string true "图片标题" example(证件照)
//	@Param        folder_id formData uint true "所属文件夹ID" example(1)
//	@Param        tag_ids formData string false "关联的标签ID" example(1)
//	@Success 200 {object} dto.OkResponse[dto.PictureStoreResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures [post]
//	@Security     UserIDAuth
func (r *PictureController) Store(ctx http.Context) http.Response {
	validator, err := ctx.Request().Validate(map[string]any{
		"image":     "required|file|mimetypes:image/jpeg,image/png,image/gif,image/webp,image/bmp,image/svg+xml",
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

	uid := ctx.Value(models.UserID).(uint)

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
	rootPath := strconv.FormatUint(uint64(uid), 10)

	var folder models.Folder
	if err := facades.Orm().Query().
		Where("id", req.FolderID).
		Where("user_id", uid).
		First(&folder); err != nil {
		return response.BadRequest(ctx, "目录不存在", nil)
	}

	// 若文件名已存在，则依次追加 (1)、(2)…… 直到不重复
	storage := facades.Storage().Disk("pictures")
	fileName := originalName
	counter := 1
	if folder.Path != "" {
		for {
			candidate := filepath.Join(folder.Path, fileName)
			if _, err := os.Stat(candidate); err != nil {
				break
			}
			fileName = fmt.Sprintf("%s(%d)%s", nameWithoutExt, counter, ext)
			counter++
		}
	} else {
		for storage.Exists(filepath.Join(rootPath, fileName)) {
			fileName = fmt.Sprintf("%s(%d)%s", nameWithoutExt, counter, ext)
			counter++
		}
	}

	var savedPath string
	if folder.Path != "" {
		savedPath = filepath.Join(folder.Path, fileName)
		if err := os.MkdirAll(folder.Path, 0755); err != nil {
			return response.InternalServerError(ctx, "创建图片目录失败", "E1", err)
		}
		data, err := os.ReadFile(file.File())
		if err != nil {
			return response.InternalServerError(ctx, "读取图片失败", "E1", err)
		}
		if err := os.WriteFile(savedPath, data, 0644); err != nil {
			return response.InternalServerError(ctx, "保存图片失败", "E1", err)
		}
	} else {
		// 保存图片到 pictures 磁盘
		savedPath, err = storage.PutFileAs(rootPath, file, fileName)
		if err != nil {
			return response.InternalServerError(ctx, "保存图片失败", "E1", err)
		}
	}

	// 记录已成功的路径，后续任意步骤失败则清理
	var thumbPath string
	success := false
	defer func() {
		if !success {
			_ = deletePictureFile(storage, savedPath, "")
			if thumbPath != "" && thumbPath != savedPath {
				_ = deletePictureFile(storage, thumbPath, "")
			}
		}
	}()

	// 获取图片文件大小
	fileSize, err := file.Size()
	if err != nil {
		return response.InternalServerError(ctx, "读取图片大小失败", "E1", err)
	}

	// 小于 10KB 的图片直接使用原图作为缩略图，不再压缩
	if fileSize < 10*1024 || ext == ".svg" {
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
			thumbPath = filepath.Join(rootPath, thumbPath)

			if err := storage.Put(thumbPath, string(thumbData)); err != nil {
				return response.InternalServerError(ctx, "保存缩略图失败", "E1", err)
			}
		}
	}

	// 校验图片类型
	picType := models.PictureTypeFromExt(ext)
	if picType == 0 {
		return response.BadRequest(ctx, "不支持的图片格式，仅支持 JPG/PNG/GIF/WebP/BMP/SVG", nil)
	}

	// 保存图片记录到数据库
	picture := models.Picture{
		UserID:       uid,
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

// Edit 保存编辑后的图片
//
//	@Summary      保存编辑后的图片
//	@Description  将前端处理后的图片覆盖原图或在同目录保存为副本。overwrite 保留原文件的目录与文件名，copy 在原目录新建文件
//	@Tags         图片
//	@Accept       multipart/form-data
//	@Param        id path uint true "图片ID" example(1)
//	@Param        image formData file true "处理后的图片"
//	@Param        mode formData string true "保存方式：overwrite 覆盖原图，copy 保存为副本" example(overwrite)
//	@Param        ext formData string true "导出文件扩展名，含点号，如 .jpg" example(.jpg)
//	@Success 200 {object} dto.OkResponse[dto.PictureEditResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/{id}/edit [post]
//	@Security     UserIDAuth
func (r *PictureController) Edit(ctx http.Context) http.Response {
	validator, err := ctx.Request().Validate(map[string]any{
		"id":    "required|uint|min:1",
		"image": "required|file|mimetypes:image/jpeg,image/png,image/gif,image/webp,image/bmp,image/svg+xml",
		"mode":  "required|string|in:overwrite,copy",
		"ext":   "required|string",
	})
	if err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E1", err)
	}
	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	id := ctx.Request().RouteInt("id")
	uid := ctx.Value(models.UserID).(uint)

	var req dto.PictureEditRequest
	if err := validator.Bind(&req); err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E2", err)
	}

	// 校验扩展名，只允许已知图片类型
	ext := strings.ToLower(req.Ext)
	picType := models.PictureTypeFromExt(ext)
	if picType == 0 {
		return response.BadRequest(ctx, "不支持的图片格式", nil)
	}

	file, err := ctx.Request().File("image")
	if err != nil || file == nil {
		return response.BadRequest(ctx, "请选择图片", nil)
	}

	// 查原图（含用户隔离）
	var picture models.Picture
	if err := facades.Orm().Query().
		Where("id", id).
		Where("user_id", uid).
		With("Tags").
		First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	storage := facades.Storage().Disk("pictures")

	// 原图所在目录与文件名（去掉旧扩展名）
	oldDir := filepath.Dir(picture.Src)
	oldBase := strings.TrimSuffix(filepath.Base(picture.Src), filepath.Ext(picture.Src))
	// 原图是否为挂载目录里的绝对路径
	absSrc := filepath.IsAbs(picture.Src)

	// 决定目标路径：覆盖用原文件名换扩展名；副本追加 -副本 并避重名
	fileName := oldBase + ext
	if req.Mode == "copy" {
		base := oldBase + "-副本"
		fileName = base + ext
		counter := 1
		for {
			candidate := filepath.Join(oldDir, fileName)
			exists := false
			if absSrc {
				_, statErr := os.Stat(candidate)
				exists = statErr == nil
			} else {
				exists = storage.Exists(candidate)
			}
			if !exists {
				break
			}
			fileName = fmt.Sprintf("%s(%d)%s", base, counter, ext)
			counter++
		}
	}

	savedPath := filepath.Join(oldDir, fileName)

	// 写图片文件：绝对路径（挂载目录）用 os，相对路径用 pictures 磁盘
	if absSrc {
		if err := os.MkdirAll(oldDir, 0755); err != nil {
			return response.InternalServerError(ctx, "创建图片目录失败", "E1", err)
		}
		data, err := os.ReadFile(file.File())
		if err != nil {
			return response.InternalServerError(ctx, "读取图片失败", "E1", err)
		}
		if err := os.WriteFile(savedPath, data, 0644); err != nil {
			return response.InternalServerError(ctx, "保存图片失败", "E1", err)
		}
	} else {
		if _, err := storage.PutFileAs(oldDir, file, fileName); err != nil {
			return response.InternalServerError(ctx, "保存图片失败", "E2", err)
		}
	}

	// 成功前的清理：任一步失败则回滚新写的文件
	success := false
	defer func() {
		if !success {
			_ = deletePictureFile(storage, savedPath, "")
		}
	}()

	// 缩略图：小图/SVG 直接用原图，否则生成 200px jpg 存到用户目录
	thumbPath := ""
	fileSize, err := file.Size()
	if err != nil {
		return response.InternalServerError(ctx, "读取图片大小失败", "E1", err)
	}
	if fileSize >= 10*1024 && ext != ".svg" {
		thumbData, err := utils.GenerateThumbnail(file.File(), 200)
		if err != nil {
			return response.InternalServerError(ctx, "生成缩略图失败", "E1", err)
		}
		if thumbData != nil {
			rootPath := strconv.FormatUint(uint64(uid), 10)
			thumbName := strings.TrimSuffix(fileName, ext) + "_thumb.jpg"
			thumbPath = filepath.Join(rootPath, thumbName)
			if err := storage.Put(thumbPath, string(thumbData)); err != nil {
				return response.InternalServerError(ctx, "保存缩略图失败", "E1", err)
			}
		}
	}
	if thumbPath == "" {
		thumbPath = savedPath
	}

	if req.Mode == "overwrite" {
		// 扩展名变化导致路径变化时，删除旧文件与旧缩略图
		if picture.Src != savedPath || picture.ThumbnailSrc != thumbPath {
			oldThumb := picture.ThumbnailSrc
			if picture.Src != savedPath {
				_ = deletePictureFile(storage, picture.Src, "")
			}
			if oldThumb != "" && oldThumb != thumbPath && oldThumb != picture.Src {
				_ = deletePictureFile(storage, "", oldThumb)
			}
		}
		picture.Src = savedPath
		picture.ThumbnailSrc = thumbPath
		picture.Size = uint(fileSize)
		picture.Type = picType
		picture.Date = carbon.Date{Carbon: carbon.Now()}
		if _, err := facades.Orm().Query().Model(&models.Picture{}).
			Where("id", id).Where("user_id", uid).
			Update(map[string]any{
				"src": picture.Src, "thumbnail_src": picture.ThumbnailSrc,
				"size": picture.Size, "type": picture.Type, "date": picture.Date,
			}); err != nil {
			return response.InternalServerError(ctx, "更新图片失败", "E1", err)
		}
		success = true
		return response.Ok(ctx, "覆盖成功", dto.PictureEditResponseData{
			ID: uint(id), Path: savedPath,
		})
	}

	// copy：新建记录，复制标题/目录/标签，不收藏
	newPicture := models.Picture{
		UserID:       uid,
		FolderID:     picture.FolderID,
		Src:          savedPath,
		ThumbnailSrc: thumbPath,
		Title:        picture.Title + " 副本",
		Size:         uint(fileSize),
		Type:         picType,
		Date:         carbon.Date{Carbon: carbon.Now()},
	}
	if err := facades.Orm().Query().Create(&newPicture); err != nil {
		return response.InternalServerError(ctx, "保存副本记录失败", "E1", err)
	}
	if len(picture.Tags) > 0 {
		tagIDs := collect.Map(picture.Tags, func(t models.Tag, _ int) uint {
			return t.ID
		})
		var tags []models.Tag
		if err := facades.Orm().Query().Where("id", tagIDs).Find(&tags); err == nil {
			_ = facades.Orm().Query().Model(&newPicture).Association("Tags").Append(tags)
		}
	}

	success = true
	return response.Ok(ctx, "保存副本成功", dto.PictureEditResponseData{
		ID: newPicture.ID, Path: savedPath,
	})
}

// EditByPath 编辑保存图库外的图片
//
//	@Summary      编辑保存图库外的图片
//	@Description  供飞牛文件打开方式使用：把编辑后的图片保存到原文件所在目录，不写入图库（不创建或修改图片记录）
//	@Tags         图片
//	@Accept       multipart/form-data
//	@Param        image formData file true "处理后的图片"
//	@Param        path formData string true "原图片的绝对路径" example(/vol1/Photos/example.jpg)
//	@Param        mode formData string true "保存方式：overwrite 覆盖原图，copy 保存为副本" example(overwrite)
//	@Param        ext formData string true "导出文件扩展名，含点号，如 .jpg" example(.jpg)
//	@Success 200 {object} dto.OkResponse[dto.PictureEditResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/edit-by-path [post]
//	@Security     UserIDAuth
func (r *PictureController) EditByPath(ctx http.Context) http.Response {
	validator, err := ctx.Request().Validate(map[string]any{
		"image": "required|file|mimetypes:image/jpeg,image/png,image/gif,image/webp,image/bmp,image/svg+xml",
		"path":  "required|string",
		"mode":  "required|string|in:overwrite,copy",
		"ext":   "required|string",
	})
	if err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E1", err)
	}
	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var req dto.PictureEditByPathRequest
	if err := validator.Bind(&req); err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E2", err)
	}

	ext := strings.ToLower(req.Ext)
	if models.PictureTypeFromExt(ext) == 0 {
		return response.BadRequest(ctx, "不支持的图片格式", nil)
	}

	originalPath := filepath.Clean(strings.TrimSpace(req.Path))
	if !filepath.IsAbs(originalPath) {
		return response.BadRequest(ctx, "图片路径必须是绝对路径", nil)
	}
	if fi, statErr := os.Stat(originalPath); statErr != nil || fi.IsDir() {
		return response.BadRequest(ctx, "原图片文件不存在", nil)
	}

	file, err := ctx.Request().File("image")
	if err != nil || file == nil {
		return response.BadRequest(ctx, "请选择图片", nil)
	}

	oldDir := filepath.Dir(originalPath)
	oldBase := strings.TrimSuffix(filepath.Base(originalPath), filepath.Ext(originalPath))

	// 决定目标路径：覆盖用原文件名换扩展名；副本追加 -副本 并避重名
	fileName := oldBase + ext
	if req.Mode == "copy" {
		base := oldBase + "-副本"
		fileName = base + ext
		counter := 1
		for {
			if _, statErr := os.Stat(filepath.Join(oldDir, fileName)); statErr != nil {
				break
			}
			fileName = fmt.Sprintf("%s(%d)%s", base, counter, ext)
			counter++
		}
	}
	savedPath := filepath.Join(oldDir, fileName)

	if err := os.MkdirAll(oldDir, 0755); err != nil {
		return response.InternalServerError(ctx, "创建图片目录失败", "E1", err)
	}
	data, err := os.ReadFile(file.File())
	if err != nil {
		return response.InternalServerError(ctx, "读取图片失败", "E1", err)
	}
	if err := os.WriteFile(savedPath, data, 0644); err != nil {
		return response.InternalServerError(ctx, "保存图片失败", "E1", err)
	}

	// 覆盖且扩展名变化导致路径变化时，删除旧文件
	if req.Mode == "overwrite" && savedPath != originalPath {
		_ = os.Remove(originalPath)
	}

	return response.Ok(ctx, "保存成功", dto.PictureEditResponseData{
		ID:   0,
		Path: savedPath,
	})
}

// Stats 图片统计
//
//	@Summary      图片统计
//	@Description  获取图片统计
//	@Tags         图片
//	@Success 200 {object} dto.OkResponse[dto.PictureStatsResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/stats [get]
//	@Security     UserIDAuth
func (r *PictureController) Stats(ctx http.Context) http.Response {
	var total, starred, recent, trash int64
	var err error

	uid := ctx.Value(models.UserID)

	if total, err = facades.Orm().Query().
		Where("user_id", uid).
		Model(&models.Picture{}).
		Count(); err != nil {
		return response.InternalServerError(ctx, "统计所有图片的总数失败", "E1", err)
	}

	if starred, err = facades.Orm().Query().
		Where("user_id", uid).
		Model(&models.Picture{}).
		Where("starred", true).
		Count(); err != nil {
		return response.InternalServerError(ctx, "统计收藏图片的总数失败", "E1", err)
	}

	if recent, err = facades.Orm().Query().
		Where("user_id", uid).
		Model(&models.Picture{}).
		Where("created_at > ?", carbon.Now().SubDays(7)).
		Count(); err != nil {
		return response.InternalServerError(ctx, "统计最近上传图片的总数失败", "E1", err)
	}

	if trash, err = facades.Orm().Query().
		Model(&models.Picture{}).
		Where("user_id", uid).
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

// Trash 获取回收站中的图片
//
//	@Summary      获取回收站中的图片
//	@Description  获取回收站中的图片
//	@Tags         图片
//	@Success 200 {object} dto.OkPictureTrashItemResponse "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/trash [get]
//	@Security     UserIDAuth
func (r *PictureController) Trash(ctx http.Context) http.Response {
	var pictures []models.Picture
	uid := ctx.Value(models.UserID)

	if err := facades.Orm().Query().WithTrashed().
		Where("deleted_at IS NOT NULL").
		With("Tags").
		Where("user_id", uid).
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
			ID:        p.ID,
			FileUrl:   fmt.Sprintf("/app/pichub/api/pictures/%d/file", p.ID),
			ThumbUrl:  fmt.Sprintf("/app/pichub/api/pictures/%d/thumbnail", p.ID),
			Title:     p.Title,
			Size:      p.Size,
			Date:      p.Date.String(),
			Type:      uint8(p.Type),
			Starred:   p.Starred,
			FolderID:  p.FolderID,
			Tags:      tagNames,
			DeletedAt: carbon.Date{Carbon: carbon.FromStdTime(p.DeletedAt.Time)},
		})
	}

	return response.Ok(ctx, "获取成功", items)
}

// ToggleStar 切换收藏状态
//
//	@Summary      切换收藏状态
//	@Description  切换收藏状态
//	@Tags         图片
//	@Param        id path int true "图片ID" example(1)
//	@Success 200 {object} dto.OkResponse[dto.PictureToggleStarResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/{id}/star [put]
//	@Security     UserIDAuth
func (r *PictureController) ToggleStar(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	uid := ctx.Value(models.UserID)

	var picture models.Picture
	if err := facades.Orm().Query().
		Where("id", id).
		Where("user_id", uid).
		First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	picture.Starred = !picture.Starred
	if _, err := facades.Orm().Query().
		Model(&models.Picture{}).
		Where("id", id).
		Where("user_id", uid).
		Update("starred", picture.Starred); err != nil {
		return response.InternalServerError(ctx, "操作失败", "E1", err)
	}

	return response.Ok(ctx, "操作成功", dto.PictureToggleStarResponseData{
		Starred: picture.Starred,
	})
}

// EmptyTrash 清空回收站图片
//
//	@Summary      清空回收站图片
//	@Description  清空回收站图片
//	@Tags         图片
//	@Success 200 {object} dto.OkResponse[dto.PictureDeleteTrashResponseData] "成功响应"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/trash [delete]
//	@Security     UserIDAuth
func (r *PictureController) EmptyTrash(ctx http.Context) http.Response {
	var pictures []models.Picture
	uid := ctx.Value(models.UserID)

	if err := facades.Orm().Query().
		WithTrashed().
		Where("user_id", uid).
		Where("deleted_at IS NOT NULL").
		Find(&pictures); err != nil {
		return response.InternalServerError(ctx, "获取回收站列表失败", "E1", err)
	}

	disk := facades.Storage().Disk("pictures")
	ids := make([]any, 0, len(pictures))
	for _, p := range pictures {
		ids = append(ids, p.ID)
		_ = deletePictureFile(disk, p.Src, p.ThumbnailSrc)
	}

	if len(ids) > 0 {
		if _, err := facades.Orm().Query().WithTrashed().
			WhereIn("id", ids).
			Where("user_id", uid).
			ForceDelete(&models.Picture{}); err != nil {
			return response.InternalServerError(ctx, "清空回收站失败", "E1", err)
		}
	}

	return response.Ok(ctx, "回收站已清空", dto.PictureDeleteTrashResponseData{
		Count: len(ids),
	})
}

// Destroy 删除图片
//
//	@Summary      删除图片
//	@Description  删除图片
//	@Tags         图片
//	@Param        id path int true "图片ID" example(1)
//	@Success 200 {object} dto.OkResponse[dto.EmptyData] "成功响应"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/{id} [delete]
//	@Security     UserIDAuth
func (r *PictureController) Destroy(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	uid := ctx.Value(models.UserID)

	var picture models.Picture
	if err := facades.Orm().Query().
		Where("id", id).
		Where("user_id", uid).
		First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}

	if _, err := facades.Orm().Query().
		Where("id", id).
		Where("user_id", uid).
		Delete(&picture); err != nil {
		return response.InternalServerError(ctx, "删除失败", "E1", err)
	}

	return response.Ok[any](ctx, "删除成功", http.Json{})
}

// ForceDelete 彻底删除图片
//
//	@Summary      彻底删除图片
//	@Description  彻底删除图片
//	@Tags         图片
//	@Param        id path int true "图片ID" example(1)
//	@Success 200 {object} dto.OkResponse[dto.EmptyData] "成功响应"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/{id}/force [delete]
//	@Security     UserIDAuth
func (r *PictureController) ForceDelete(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	uid := ctx.Value(models.UserID)

	var picture models.Picture
	if err := facades.Orm().Query().
		WithTrashed().
		Where("id", id).
		Where("user_id", uid).
		First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}
	if !picture.DeletedAt.Valid {
		return response.BadRequest(ctx, "图片不在回收站中", nil)
	}

	// 删除文件
	_ = deletePictureFile(
		facades.Storage().Disk("pictures"),
		picture.Src,
		picture.ThumbnailSrc,
	)

	// 硬删除数据库记录
	if _, err := facades.Orm().Query().
		WithTrashed().
		Where("id", id).
		Where("user_id", uid).
		ForceDelete(&picture); err != nil {
		return response.InternalServerError(ctx, "彻底删除失败", "E1", err)
	}

	return response.Ok[any](ctx, "已彻底删除", http.Json{})
}

// Restore 从回收站恢复图片
//
//	@Summary      从回收站恢复图片
//	@Description  从回收站恢复图片
//	@Tags         图片
//	@Param        id path int true "图片ID" example(1)
//	@Success 200 {object} dto.OkResponse[dto.EmptyData] "成功响应"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/{id}/restore [put]
//	@Security     UserIDAuth
func (r *PictureController) Restore(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	uid := ctx.Value(models.UserID)

	var picture models.Picture
	if err := facades.Orm().Query().
		WithTrashed().
		Where("id", id).
		Where("user_id", uid).
		First(&picture); err != nil {
		return response.NotFound(ctx, "图片不存在")
	}
	if !picture.DeletedAt.Valid {
		return response.BadRequest(ctx, "图片不在回收站中", nil)
	}

	if _, err := facades.Orm().Query().
		Model(&picture).
		WithTrashed().
		Where("user_id", uid).
		Restore(); err != nil {
		return response.InternalServerError(ctx, "恢复失败", "E1", err)
	}

	return response.Ok[any](ctx, "恢复成功", http.Json{})
}

// Update 修改图片信息
//
//	@Summary      修改图片信息
//	@Description  修改图片信息
//	@Tags         图片
//	@Param        id path int true "图片ID" example(1)
//	@Param        picture body dto.PictureUpdateRequest true "修改图片信息的请求" example({\"title\":\"证件照\", \"folder_id\":\"1\", \"tag_ids\":[1,2]})
//	@Success 200 {object} dto.OkResponse[dto.EmptyData] "成功响应"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/{id} [put]
//	@Security     UserIDAuth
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
		Where("user_id", uid).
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

// BatchDestroy 批量删除图片
//
//	@Summary      批量删除图片
//	@Description  将选中的图片批量移入回收站（软删除）
//	@Tags         图片
//	@Param        request body dto.PictureBatchRequest true "批量删除的请求" example({\"ids\":[1,2,3]})
//	@Success 200 {object} dto.OkResponse[dto.PictureBatchResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/batch [delete]
//	@Security     UserIDAuth
func (r *PictureController) BatchDestroy(ctx http.Context) http.Response {
	var req dto.PictureBatchRequest
	if err := ctx.Request().Bind(&req); err != nil {
		return response.BadRequest(ctx, "参数错误", nil)
	}
	if len(req.IDs) == 0 {
		return response.BadRequest(ctx, "请选择要删除的图片", nil)
	}

	uid := ctx.Value(models.UserID)

	if _, err := facades.Orm().Query().
		Where("id", req.IDs).
		Where("user_id", uid).
		Delete(&models.Picture{}); err != nil {
		return response.InternalServerError(ctx, "删除失败", "E1", err)
	}

	return response.Ok(ctx, "删除成功", dto.PictureBatchResponseData{
		Count: len(req.IDs),
	})
}

// BatchStar 批量收藏图片
//
//	@Summary      批量收藏图片
//	@Description  将选中的图片批量设为已收藏
//	@Tags         图片
//	@Param        request body dto.PictureBatchRequest true "批量收藏的请求" example({\"ids\":[1,2,3]})
//	@Success 200 {object} dto.OkResponse[dto.PictureBatchResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/batch/star [put]
//	@Security     UserIDAuth
func (r *PictureController) BatchStar(ctx http.Context) http.Response {
	var req dto.PictureBatchRequest
	if err := ctx.Request().Bind(&req); err != nil {
		return response.BadRequest(ctx, "参数错误", nil)
	}
	if len(req.IDs) == 0 {
		return response.BadRequest(ctx, "请选择要收藏的图片", nil)
	}

	uid := ctx.Value(models.UserID)

	if _, err := facades.Orm().Query().Model(&models.Picture{}).
		Where("id", req.IDs).
		Where("user_id", uid).
		Update("starred", true); err != nil {
		return response.InternalServerError(ctx, "操作失败", "E1", err)
	}

	return response.Ok(ctx, "操作成功", dto.PictureBatchResponseData{
		Count: len(req.IDs),
	})
}

// BatchUnstar 批量取消收藏图片
//
//	@Summary      批量取消收藏图片
//	@Description  将选中的图片批量取消收藏
//	@Tags         图片
//	@Param        request body dto.PictureBatchRequest true "批量取消收藏的请求" example({\"ids\":[1,2,3]})
//	@Success 200 {object} dto.OkResponse[dto.PictureBatchResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/batch/unstar [put]
//	@Security     UserIDAuth
func (r *PictureController) BatchUnstar(ctx http.Context) http.Response {
	var req dto.PictureBatchRequest
	if err := ctx.Request().Bind(&req); err != nil {
		return response.BadRequest(ctx, "参数错误", nil)
	}
	if len(req.IDs) == 0 {
		return response.BadRequest(ctx, "请选择要取消收藏的图片", nil)
	}

	uid := ctx.Value(models.UserID)

	if _, err := facades.Orm().Query().Model(&models.Picture{}).
		Where("id", req.IDs).
		Where("user_id", uid).
		Update("starred", false); err != nil {
		return response.InternalServerError(ctx, "操作失败", "E1", err)
	}

	return response.Ok(ctx, "操作成功", dto.PictureBatchResponseData{
		Count: len(req.IDs),
	})
}

// BatchMove 批量移动图片
//
//	@Summary      批量移动图片
//	@Description  将选中的图片批量移动到指定目录
//	@Tags         图片
//	@Param        request body dto.PictureBatchMoveRequest true "批量移动的请求" example({\"ids\":[1,2,3],\"folder_id\":5})
//	@Success 200 {object} dto.OkResponse[dto.PictureBatchResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/batch/move [put]
//	@Security     UserIDAuth
func (r *PictureController) BatchMove(ctx http.Context) http.Response {
	var req dto.PictureBatchMoveRequest
	if err := ctx.Request().Bind(&req); err != nil {
		return response.BadRequest(ctx, "参数错误", nil)
	}
	if len(req.IDs) == 0 {
		return response.BadRequest(ctx, "请选择要移动的图片", nil)
	}

	uid := ctx.Value(models.UserID)

	if _, err := facades.Orm().Query().Model(&models.Picture{}).
		Where("id", req.IDs).
		Where("user_id", uid).
		Update("folder_id", req.FolderID); err != nil {
		return response.InternalServerError(ctx, "移动失败", "E1", err)
	}

	return response.Ok(ctx, "移动成功", dto.PictureBatchResponseData{
		Count: len(req.IDs),
	})
}

// BatchDownload 批量下载图片
//
//	@Summary      批量下载图片
//	@Description  将选中的图片打包为 zip 压缩包并下载
//	@Tags         图片
//	@Produce      application/octet-stream
//	@Param        request body dto.PictureBatchRequest true "批量下载的请求" example({\"ids\":[1,2,3]})
//	@Success 200 {string} string "zip 压缩包二进制"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/pictures/batch/download [post]
//	@Security     UserIDAuth
func (r *PictureController) BatchDownload(ctx http.Context) http.Response {
	var req dto.PictureBatchRequest
	if err := ctx.Request().Bind(&req); err != nil {
		return response.BadRequest(ctx, "参数错误", nil)
	}
	if len(req.IDs) == 0 {
		return response.BadRequest(ctx, "请选择要下载的图片", nil)
	}

	uid := ctx.Value(models.UserID)

	var pictures []models.Picture
	if err := facades.Orm().Query().
		Where("id", req.IDs).
		Where("user_id", uid).
		Find(&pictures); err != nil {
		return response.InternalServerError(ctx, "获取图片失败", "E1", err)
	}

	disk := facades.Storage().Disk("pictures")
	buf := new(bytes.Buffer)
	zw := zip.NewWriter(buf)
	used := make(map[string]bool)
	for _, p := range pictures {
		data, err := disk.GetBytes(p.Src)
		if err != nil {
			continue
		}

		// zip 内文件名：优先用标题，若标题缺少扩展名则补充
		name := p.Title
		if filepath.Ext(name) == "" {
			name += filepath.Ext(p.Src)
		}
		// 处理重名：依次追加 (1)、(2)…… 直到不重复
		if used[name] {
			ext := filepath.Ext(name)
			base := strings.TrimSuffix(name, ext)
			for i := 1; ; i++ {
				candidate := fmt.Sprintf("%s(%d)%s", base, i, ext)
				if !used[candidate] {
					name = candidate
					break
				}
			}
		}
		used[name] = true

		f, err := zw.Create(name)
		if err != nil {
			continue
		}
		_, _ = f.Write(data)
	}
	if err := zw.Close(); err != nil {
		return response.InternalServerError(ctx, "生成压缩包失败", "E1", err)
	}

	ctx.Response().Header("Content-Disposition", fmt.Sprintf(`attachment; filename="pictures_%d.zip"`, len(pictures)))
	return ctx.Response().Data(http.StatusOK, "application/zip", buf.Bytes())
}

// deletePictureFile 删除文件，通过路径使用删除方法
func deletePictureFile(disk filesystem.Driver, src, thumbnailSrc string) error {
	if src != "" {
		if filepath.IsAbs(src) {
			if err := os.Remove(src); err != nil && !os.IsNotExist(err) {
				return err
			}
		} else {
			if err := disk.Delete(src); err != nil {
				return err
			}
		}
	}

	if thumbnailSrc != "" && thumbnailSrc != src {
		if filepath.IsAbs(thumbnailSrc) {
			if err := os.Remove(thumbnailSrc); err != nil && !os.IsNotExist(err) {
				return err
			}
		} else {
			if err := disk.Delete(thumbnailSrc); err != nil {
				return err
			}
		}
	}

	return nil
}

// PicturePath 解析图片真实文件路径：
// 绝对路径（扫描导入）走 root 磁盘，相对路径（上传）走 pictures 磁盘
func picturePath(src string) string {
	if filepath.IsAbs(src) {
		return src
	}
	return facades.Storage().Disk("pictures").Path(src)
}
