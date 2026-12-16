package controllers

import (
	"fmt"
	"os"
	"path/filepath"
	"pichub/app/facades"
	"pichub/app/http/dto"
	"pichub/app/http/response"
	"pichub/app/jobs"
	"pichub/app/models"
	"pichub/app/scopes"
	"slices"
	"strings"

	"github.com/goravel/framework/contracts/http"
	"github.com/goravel/framework/contracts/queue"
	"github.com/goravel/framework/support/collect"
	"github.com/goravel/framework/validation"
)

type FolderController struct {
	// Dependent services
}

func NewFolderController() *FolderController {
	return &FolderController{
		// Inject services
	}
}

// Index 获取目录列表
//
//	@Summary      获取目录列表
//	@Description  获取当前用户创建的目录列表
//	@Tags         目录
//	@Success 200 {object} dto.OkResponse[[]dto.FolderIndexResponseData] "成功响应"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/folders [get]
//	@Security     UserIDAuth
func (r *FolderController) Index(ctx http.Context) http.Response {
	userID := ctx.Value(models.UserID).(uint)

	var folders []models.Folder
	if err := facades.Orm().Query().Scopes(scopes.User(userID)).
		OrderByRaw("sort_order asc, id asc").
		Get(&folders); err != nil {
		return response.InternalServerError(ctx, "检索数据失败", "E1", err)
	}

	// 统计每个目录下的图片数量（排除软删除），用于挂载目录选择时禁用已关联文件的目录
	type pictureCountRow struct {
		FolderID uint
		Count    int64
	}
	var counts []pictureCountRow
	if err := facades.Orm().Query().Model(&models.Picture{}).
		Select("folder_id, count(*) as count").
		Scopes(scopes.User(userID)).
		GroupBy("folder_id").
		Get(&counts); err != nil {
		return response.InternalServerError(ctx, "统计图片失败", "E2", err)
	}

	countMap := make(map[uint]int64, len(counts))
	for _, c := range counts {
		countMap[c.FolderID] = c.Count
	}

	res := make([]dto.FolderIndexResponseData, 0, len(folders))
	for _, f := range folders {
		res = append(res, dto.FolderIndexResponseData{
			ID:           f.ID,
			Name:         f.Name,
			ParentID:     f.ParentID,
			Path:         f.Path,
			ScanLayout:   int(f.ScanLayout),
			SortOrder:    f.SortOrder,
			PictureCount: countMap[f.ID],
		})
	}

	return response.Ok(ctx, "获取成功", res)
}

// Store 添加目录
//
//	@Summary      添加目录
//	@Description  添加目录；若父级为挂载目录，则同步在真实文件系统中创建对应目录
//	@Tags         目录
//	@Param        folder body dto.FolderStoreRequest true "创建目录的请求参数"
//	@Success 200 {object} dto.OkResponse[dto.FolderStoreResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/folders [post]
//	@Security     UserIDAuth
func (r *FolderController) Store(ctx http.Context) http.Response {
	validator, err := ctx.Request().Validate(map[string]any{
		"name":      "required|max:50",
		"parent_id": "uint",
	})
	if err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E1", err)
	}

	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var req dto.FolderStoreRequest
	if err := validator.Bind(&req); err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E2", err)
	}

	userID := ctx.Value(models.UserID).(uint)

	// 新目录追加到同级末尾
	var lastFolder models.Folder
	if err := facades.Orm().Query().
		Where("user_id", userID).
		Where("parent_id", req.ParentID).
		OrderByRaw("sort_order desc, id desc").
		First(&lastFolder); err != nil {
		return response.InternalServerError(ctx, "检索数据失败", "E4", err)
	}

	folder := models.Folder{
		UserID:    userID,
		Name:      req.Name,
		ParentID:  req.ParentID,
		SortOrder: lastFolder.SortOrder + 1,
	}

	// 若父级是挂载目录，则在真实文件系统中同步创建对应目录，使应用内目录与磁盘目录保持一致
	realDir := ""
	if req.ParentID > 0 {
		var parent models.Folder
		if err := facades.Orm().Query().
			Where("id", req.ParentID).
			Where("user_id", userID).
			First(&parent); err != nil {
			return response.BadRequest(ctx, "父级目录不存在", nil)
		}

		if parent.Path != "" {
			realDir = filepath.Join(parent.Path, req.Name)
			if err := os.MkdirAll(realDir, 0755); err != nil {
				return response.InternalServerError(ctx, "创建目录失败", "E3", err)
			}
			// 该目录对应真实磁盘目录（视为挂载子目录）；ScanLayout 仅用于标记「直接挂载」的目录，子挂载保持 0
			folder.Path = realDir
		}
	}

	if err := facades.Orm().Query().Create(&folder); err != nil {
		// 数据库创建失败时，清理刚创建的空目录，避免留下不一致的磁盘目录
		if realDir != "" {
			_ = os.Remove(realDir)
		}
		return response.InternalServerError(ctx, "检索数据失败", "E1", err)
	}

	return response.Ok(ctx, "创建成功", dto.FolderStoreResponseData{
		ID:       folder.ID,
		Name:     folder.Name,
		ParentID: folder.ParentID,
	})
}

// Update 重命名目录
//
//	@Summary      重命名目录
//	@Description  重命名指定目录
//	@Tags         目录
//	@Param        id path uint true "目录ID" example(3)
//	@Param        request body dto.FolderRenameRequest true "重命名目录的请求参数"
//	@Success 200 {object} dto.OkResponse[dto.FolderStoreResponseData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/folders/{id} [put]
//	@Security     UserIDAuth
func (r *FolderController) Update(ctx http.Context) http.Response {
	userID := ctx.Value(models.UserID).(uint)
	folderID := ctx.Request().RouteInt("id")

	validator, err := ctx.Request().Validate(map[string]any{
		"name": "required|max:50",
	})
	if err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E1", err)
	}

	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var req dto.FolderRenameRequest
	if err := validator.Bind(&req); err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E2", err)
	}

	var folder models.Folder
	if err := facades.Orm().Query().
		Where("id", folderID).
		Where("user_id", userID).
		First(&folder); err != nil {
		return response.BadRequest(ctx, "目录不存在", nil)
	}

	folder.Name = req.Name
	if err := facades.Orm().Query().Save(&folder); err != nil {
		return response.InternalServerError(ctx, "重命名失败", "E1", err)
	}

	return response.Ok(ctx, "重命名成功", dto.FolderStoreResponseData{
		ID:       folder.ID,
		Name:     folder.Name,
		ParentID: folder.ParentID,
	})
}

// Sort 调整同级目录顺序
//
//	@Summary      调整目录顺序
//	@Description  调整同一父级下目录的显示顺序；只允许同级排序，传入的目录必须全部属于该父级且不能遗漏
//	@Tags         目录
//	@Param        request body dto.FolderSortRequest true "目录排序请求参数" example({"parent_id":0,"ids":[3,1,2]})
//	@Success 200 {object} dto.OkResponse[dto.EmptyData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/folders/sort [put]
//	@Security     UserIDAuth
func (r *FolderController) Sort(ctx http.Context) http.Response {
	var req dto.FolderSortRequest
	if err := ctx.Request().Bind(&req); err != nil {
		return response.BadRequest(ctx, "参数错误", nil)
	}
	if len(req.IDs) == 0 {
		return response.BadRequest(ctx, "没有需要排序的目录", nil)
	}

	userID := ctx.Value(models.UserID).(uint)

	// 只允许同级排序：传入的目录必须与该父级下的全部目录完全一致，
	// 多一个（跨父级/跨用户）或少一个（遗漏）都会被拒绝。
	var siblings []models.Folder
	if err := facades.Orm().Query().
		Where("user_id", userID).
		Where("parent_id", req.ParentID).
		Find(&siblings); err != nil {
		return response.InternalServerError(ctx, "检索数据失败", "E1", err)
	}
	if len(siblings) != len(req.IDs) {
		return response.BadRequest(ctx, "只能对同一级目录排序", nil)
	}

	allowed := make(map[uint]struct{}, len(siblings))
	for _, folder := range siblings {
		allowed[folder.ID] = struct{}{}
	}
	seen := make(map[uint]struct{}, len(req.IDs))
	for _, id := range req.IDs {
		if _, ok := allowed[id]; !ok {
			return response.BadRequest(ctx, "只能对同一级目录排序", nil)
		}
		if _, duplicated := seen[id]; duplicated {
			return response.BadRequest(ctx, "目录ID不能重复", nil)
		}
		seen[id] = struct{}{}
	}

	tx, err := facades.Orm().Query().BeginTransaction()
	if err != nil {
		return response.InternalServerError(ctx, "排序失败", "E1", err)
	}

	for index, id := range req.IDs {
		if _, err := tx.Model(&models.Folder{}).
			Where("id", id).
			Where("user_id", userID).
			Update("sort_order", index); err != nil {
			_ = tx.Rollback()
			return response.InternalServerError(ctx, "排序失败", "E2", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return response.InternalServerError(ctx, "排序失败", "E3", err)
	}

	return response.Ok[any](ctx, "排序成功", http.Json{})
}

// StoreMount 新增挂载目录
//
//	@Summary      新增挂载目录
//	@Description  为指定目录设置挂载路径与扫描布局（单个挂载）；仅未挂载且为空的目录可挂载，挂载路径不能重复，且不能为系统默认图片目录及其子目录
//	@Tags         目录
//	@Param        request body dto.FolderMountItem true "新增挂载目录的请求" example({\"folder_id\":3,\"path\":\"/volume1/pichub\",\"scan_layout\":1})
//	@Success 200 {object} dto.OkResponse[dto.FolderMountItem] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/folders/mounts [post]
//	@Security     UserIDAuth
func (r *FolderController) StoreMount(ctx http.Context) http.Response {
	validator, err := ctx.Request().Validate(map[string]any{
		"folder_id":   "required|uint",
		"path":        "required|string",
		"scan_layout": "required|in:1,2",
	}, validation.Filters(map[string]any{
		"path": "trim",
	}))
	if err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E1", err)
	}

	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var req dto.FolderMountItem
	if err := ctx.Request().Bind(&req); err != nil {
		return response.BadRequest(ctx, "参数错误", nil)
	}

	layout := models.ScanLayoutType(req.ScanLayout)
	if layout != models.ScanLayoutTree && layout != models.ScanLayoutFlat {
		layout = models.ScanLayoutTree
	}

	userID := ctx.Value(models.UserID).(uint)

	var folder models.Folder
	if err := facades.Orm().Query().
		Where("id", req.FolderID).
		Where("user_id", userID).
		First(&folder); err != nil {
		return response.BadRequest(ctx, "目录不存在", nil)
	}

	// 同一个目录不允许重复挂载，仅 path 为空的目录允许挂载
	if folder.Path != "" {
		return response.BadRequest(ctx, "该目录已挂载，请先在挂载管理中解除挂载", nil)
	}

	// 仅空目录可挂载：目录下不能已有图片
	picCount, err := facades.Orm().Query().Model(&models.Picture{}).
		Where("user_id", userID).
		Where("folder_id", folder.ID).
		Count()
	if err != nil {
		return response.InternalServerError(ctx, "挂载目录失败", "E2", err)
	}
	if picCount > 0 {
		return response.BadRequest(ctx, "该目录下已有图片，不能挂载", nil)
	}

	// 仅空目录可挂载：目录下不能已有子目录
	childCount, err := facades.Orm().Query().Model(&models.Folder{}).
		Where("user_id", userID).
		Where("parent_id", folder.ID).
		Count()
	if err != nil {
		return response.InternalServerError(ctx, "挂载目录失败", "E3", err)
	}
	if childCount > 0 {
		return response.BadRequest(ctx, "该目录下已有子目录，不能挂载", nil)
	}

	// 系统默认图片目录及其子目录不允许挂载
	defaultPath := facades.Storage().Disk("pictures").Path("")
	targetPath, err := filepath.Abs(req.Path)
	if err != nil {
		targetPath = req.Path
	}
	rel, err := filepath.Rel(defaultPath, targetPath)
	if err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return response.BadRequest(ctx, "系统默认图片目录及其子目录不允许挂载", nil)
	}

	// 校验挂载路径唯一性：同一路径不允许被多个目录挂载
	// Goravel 的 First 无记录时返回 nil（零值），FirstOrFail 才会报错
	var mounted models.Folder
	if err := facades.Orm().Query().
		Where("user_id", userID).
		Where("path", req.Path).
		Where("id <> ?", req.FolderID).
		First(&mounted); err != nil {
		return response.InternalServerError(ctx, "挂载目录失败", "E1", err)
	} else if mounted.ID > 0 {
		return response.BadRequest(ctx, fmt.Sprintf("该路径已被目录「%s」挂载，请先解除挂载", mounted.Name), nil)
	}

	folder.Path = req.Path
	folder.ScanLayout = layout
	if err := facades.Orm().Query().Save(&folder); err != nil {
		return response.InternalServerError(ctx, "挂载目录失败", "E2", err)
	}

	return response.Ok(ctx, "保存成功", dto.FolderMountItem{
		FolderID:   folder.ID,
		Path:       folder.Path,
		ScanLayout: int(folder.ScanLayout),
	})
}

// DestroyMount 删除挂载目录
//
//	@Summary      删除挂载目录
//	@Description  清除指定目录的挂载配置（挂载路径与扫描布局置空，删除缩略图）
//	@Tags         目录
//	@Param        id path uint true "目录ID" example(3)
//	@Success 200 {object} dto.OkResponse[dto.EmptyData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/folders/mounts/{id} [delete]
//	@Security     UserIDAuth
func (r *FolderController) DestroyMount(ctx http.Context) http.Response {
	userID := ctx.Value(models.UserID).(uint)
	folderID := ctx.Request().RouteInt("id")

	var folder models.Folder
	if err := facades.Orm().Query().
		Where("id", folderID).
		Where("user_id", userID).
		First(&folder); err != nil {
		return response.BadRequest(ctx, "目录不存在", nil)
	}

	tx, err := facades.Orm().Query().BeginTransaction()
	if err != nil {
		return response.InternalServerError(ctx, "删除挂载失败", "E1", err)
	}

	folder.Path = ""
	folder.ScanLayout = 0
	if err := tx.Save(&folder); err != nil {
		_ = tx.Rollback()
		return response.InternalServerError(ctx, "删除挂载失败", "E1", err)
	}

	// 获取目录下的所有下级目录
	var allFolders []*models.Folder
	var ids []uint
	if err := tx.Where("user_id", userID).Find(&allFolders); err != nil {
		_ = tx.Rollback()
		return response.InternalServerError(ctx, "删除挂载失败", "E2", err)
	}
	pathMap := models.CollectDescendantPathMap(allFolders, folder.ID)
	ids = collect.Values(pathMap)

	// 获取图片的缩略图
	thumbnails := []string{}
	if err := tx.Model(&models.Picture{}).Where("user_id", userID).
		Where("folder_id", ids).
		Pluck("thumbnail_src", &thumbnails); err != nil {
		_ = tx.Rollback()
		return response.InternalServerError(ctx, "删除挂载失败", "E3", err)
	}

	// 过滤出相对路径的缩略图地址
	deleteThumbnails := make([]string, 0, len(thumbnails))
	for _, t := range thumbnails {
		if !filepath.IsAbs(t) {
			deleteThumbnails = append(deleteThumbnails, t)
		}
	}

	// 删除缩略图
	if err := facades.Storage().Disk("pictures").Delete(deleteThumbnails...); err != nil {
		_ = tx.Rollback()
		return response.InternalServerError(ctx, "删除挂载失败", "E4", err)
	}

	// 删除目录下的所有图片
	if _, err := tx.Model(&models.Picture{}).Where("user_id", userID).
		Where("folder_id", ids).
		ForceDelete(); err != nil {
		_ = tx.Rollback()
		return response.InternalServerError(ctx, "删除挂载失败", "E5", err)
	}

	// 删除所有目录
	subIDs := slices.DeleteFunc(ids, func(n uint) bool {
		return n == folder.ID
	})
	if _, err := tx.Where("id", subIDs).Delete(&models.Folder{}); err != nil {
		_ = tx.Rollback()
		return response.InternalServerError(ctx, "删除挂载失败", "E6", err)
	}

	_ = tx.Commit()

	return response.Ok[any](ctx, "删除成功", http.Json{})
}

// Scan 扫描挂载目录
//
//	@Summary      扫描挂载目录
//	@Description  扫描指定挂载目录并导入其中的图片
//	@Tags         目录
//	@Param        id path uint true "目录ID" example(3)
//	@Success 200 {object} dto.OkResponse[dto.EmptyData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/folders/{id}/scan [post]
//	@Security     UserIDAuth
func (r *FolderController) Scan(ctx http.Context) http.Response {
	userID := ctx.Value(models.UserID).(uint)
	folderID := ctx.Request().RouteInt("id")

	var folder models.Folder
	if err := facades.Orm().Query().
		Where("id", folderID).
		Where("user_id", userID).
		First(&folder); err != nil {
		return response.BadRequest(ctx, "目录不存在", nil)
	}
	if folder.Path == "" {
		return response.BadRequest(ctx, "该目录未配置挂载路径", nil)
	}

	// 加入扫描任务
	if err := facades.Queue().Job(&jobs.ScanFolder{}, []queue.Arg{
		{Type: "uint", Value: userID},
		{Type: "uint", Value: folder.ID},
	}).Dispatch(); err != nil {
		return response.InternalServerError(ctx, "扫描任务添加失败", "E1", err)
	}

	return response.Ok(ctx, "已添加扫描任务", http.Json{})
}

// Destroy 删除目录
//
//	@Summary      删除目录
//	@Description  删除指定目录及其所有下级目录；仅当该目录（含下级目录）下没有任何图片（含回收站）时才能删除。若目录为挂载目录，会尝试删除实际目录（仅实际为空时删除）
//	@Tags         目录
//	@Param        id path uint true "目录ID" example(3)
//	@Success 200 {object} dto.OkResponse[dto.EmptyData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/folders/{id} [delete]
//	@Security     UserIDAuth
func (r *FolderController) Destroy(ctx http.Context) http.Response {
	userID := ctx.Value(models.UserID).(uint)
	folderID := ctx.Request().RouteInt("id")

	var folder models.Folder
	if err := facades.Orm().Query().
		Where("id", folderID).
		Where("user_id", userID).
		First(&folder); err != nil {
		return response.BadRequest(ctx, "目录不存在", nil)
	}

	// 收集目录及其所有下级目录的 ID
	var allFolders []*models.Folder
	if err := facades.Orm().Query().Where("user_id", userID).Find(&allFolders); err != nil {
		return response.InternalServerError(ctx, "检索数据失败", "E1", err)
	}
	pathMap := models.CollectDescendantPathMap(allFolders, folder.ID)
	ids := collect.Values(pathMap)

	// 目录本身不是挂载目录但其子目录为挂载目录时不允许删除（需先解除挂载）
	if folder.Path == "" {
		for _, f := range allFolders {
			if f.Path != "" && slices.Contains(ids, f.ID) {
				return response.BadRequest(ctx, "子目录为挂载目录，请先在「挂载管理」中解除挂载", nil)
			}
		}
	}

	// 统计子树内图片数量（含回收站），有图片则不允许删除
	count, err := facades.Orm().Query().Model(&models.Picture{}).
		Where("user_id", userID).
		Where("folder_id", ids).
		WithTrashed().
		Count()
	if err != nil {
		return response.InternalServerError(ctx, "统计图片失败", "E2", err)
	}
	if count > 0 {
		return response.BadRequest(ctx, "目录下还有图片（含回收站），请先清空后再删除", nil)
	}

	// 若为挂载目录，尝试删除实际目录（仅当实际目录为空时删除，避免误删用户手动放入但未扫描的文件）
	if folder.Path != "" {
		if entries, err := os.ReadDir(folder.Path); err == nil && len(entries) == 0 {
			if err := os.Remove(folder.Path); err != nil && !os.IsNotExist(err) {
				return response.InternalServerError(ctx, "删除实际目录失败", "E3", err)
			}
		}
		// 实际目录非空或读取失败时跳过删除，不影响数据库删除
	}

	// 删除目录及其所有下级目录
	subIDs := slices.DeleteFunc(ids, func(n uint) bool {
		return n == folder.ID
	})
	if len(subIDs) > 0 {
		if _, err := facades.Orm().Query().Where("id", subIDs).Delete(&models.Folder{}); err != nil {
			return response.InternalServerError(ctx, "删除目录失败", "E1", err)
		}
	}
	if _, err := facades.Orm().Query().Delete(&folder); err != nil {
		return response.InternalServerError(ctx, "删除目录失败", "E2", err)
	}

	return response.Ok[any](ctx, "删除成功", http.Json{})
}
