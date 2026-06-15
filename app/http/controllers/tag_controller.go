package controllers

import (
	"pichub/app/facades"
	"pichub/app/http/response"
	"pichub/app/models"

	"github.com/goravel/framework/contracts/http"
)

type TagController struct{}

func NewTagController() *TagController {
	return &TagController{}
}

// Index 获取所有标签
func (r *TagController) Index(ctx http.Context) http.Response {
	var tags []models.Tag
	if err := facades.Orm().Query().OrderBy("name").Find(&tags); err != nil {
		return response.InternalServerError(ctx, "获取标签列表失败", "E1", err)
	}
	return response.Ok(ctx, "获取成功", tags)
}

// Store 创建标签
func (r *TagController) Store(ctx http.Context) http.Response {
	validator, err := ctx.Request().Validate(map[string]string{
		"name": "required|string|max_len:50",
	})
	if err != nil {
		return response.InternalServerError(ctx, "验证器创建失败", "E1", err)
	}
	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var params struct {
		Name string `json:"name" form:"name"`
	}
	if err := validator.Bind(&params); err != nil {
		return response.InternalServerError(ctx, "参数绑定失败", "E2", err)
	}

	if exists, err := facades.Orm().Query().Model(&models.Tag{}).Where("name", params.Name).Exists(); err != nil {
		return response.InternalServerError(ctx, "查询标签失败", "E3", err)
	} else if exists {
		return response.BadRequest(ctx, "标签已存在", nil)
	}

	tag := models.Tag{Name: params.Name}
	if err := facades.Orm().Query().Create(&tag); err != nil {
		return response.InternalServerError(ctx, "创建标签失败", "E1", err)
	}

	return response.Ok(ctx, "创建成功", tag)
}

// Destroy 删除标签
func (r *TagController) Destroy(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var tag models.Tag
	if err := facades.Orm().Query().Where("id", id).First(&tag); err != nil {
		return response.NotFound(ctx, "标签不存在")
	}

	if _, err := facades.Orm().Query().Where("id", id).Delete(&tag); err != nil {
		return response.InternalServerError(ctx, "删除失败", "E1", err)
	}

	return response.Ok(ctx, "删除成功", nil)
}
