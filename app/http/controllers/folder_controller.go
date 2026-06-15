package controllers

import (
	"pichub/app/facades"
	"pichub/app/http/response"
	"pichub/app/models"

	"github.com/goravel/framework/contracts/http"
	"github.com/goravel/framework/validation"
)

type FolderController struct{}

func NewFolderController() *FolderController {
	return &FolderController{}
}

// Index 获取目录列表
func (r *FolderController) Index(ctx http.Context) http.Response {
	var folders []models.Folder
	if err := facades.Orm().Query().OrderBy("created_at").Find(&folders); err != nil {
		return response.InternalServerError(ctx, "获取目录列表失败", "E1", err)
	}

	type item struct {
		ID       uint   `json:"id"`
		Name     string `json:"name"`
		ParentId uint   `json:"parentId"`
	}

	items := make([]item, 0, len(folders))
	for _, f := range folders {
		items = append(items, item{
			ID:       f.ID,
			Name:     f.Name,
			ParentId: f.ParentId,
		})
	}

	return response.Ok(ctx, "获取成功", items)
}

// Store 创建目录
func (r *FolderController) Store(ctx http.Context) http.Response {
	validator, err := facades.Validation().Make(ctx, ctx.Request().All(), map[string]string{
		"name":      "required|string|max_len:50",
		"parent_id": "uint",
	}, validation.Filters(map[string]string{
		"parent_id": "uint",
	}))
	if err != nil {
		return response.InternalServerError(ctx, "验证器创建失败", "E1", err)
	}
	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var folder models.Folder
	if err := validator.Bind(&folder); err != nil {
		return response.InternalServerError(ctx, "参数绑定失败", "E2", err)
	}

	if err := facades.Orm().Query().Create(&folder); err != nil {
		return response.InternalServerError(ctx, "创建目录失败", "E3", err)
	}

	return response.Ok(ctx, "创建成功", http.Json{"id": folder.ID, "name": folder.Name, "parentId": folder.ParentId})
}
