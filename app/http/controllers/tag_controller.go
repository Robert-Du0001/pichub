package controllers

import (
	"pichub/app/facades"
	"pichub/app/http/dto"
	"pichub/app/http/response"
	"pichub/app/models"

	"github.com/goravel/framework/contracts/http"
)

type TagController struct {
	// Dependent services
}

func NewTagController() *TagController {
	return &TagController{
		// Inject services
	}
}

// Index 获取所有标签
//
//	@Summary      获取所有标签
//	@Description  获取所有标签
//	@Tags         标签
//	@Success 200 {object} dto.OkResponse[[]dto.TagItem] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/tags [get]
//	@Security     UserIDAuth
func (r *TagController) Index(ctx http.Context) http.Response {
	var tags []models.Tag
	if err := facades.Orm().Query().OrderBy("name").Find(&tags); err != nil {
		return response.InternalServerError(ctx, "获取标签列表失败", "E1", err)
	}

	items := make([]dto.TagItem, 0, len(tags))
	for _, t := range tags {
		items = append(items, dto.TagItem{ID: t.ID, Name: t.Name})
	}
	return response.Ok(ctx, "获取成功", items)
}

// Store 创建标签
//
//	@Summary      创建标签
//	@Description  创建标签
//	@Tags         标签
//	@Param        tag body dto.TagStoreRequest true "创建标签的请求参数"
//	@Success 200 {object} dto.OkResponse[dto.TagItem] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/tags [post]
//	@Security     UserIDAuth
func (r *TagController) Store(ctx http.Context) http.Response {
	validator, err := ctx.Request().Validate(map[string]any{
		"name": "required|string|max_len:50",
	})
	if err != nil {
		return response.InternalServerError(ctx, "参数验证出错", "E1", err)
	}

	if validator.Fails() {
		return response.BadRequest(ctx, "参数错误", validator.Errors().All())
	}

	var req dto.TagStoreRequest
	if err := validator.Bind(&req); err != nil {
		return response.InternalServerError(ctx, "参数绑定失败", "E2", err)
	}

	if exists, err := facades.Orm().Query().Model(&models.Tag{}).Where("name", req.Name).Exists(); err != nil {
		return response.InternalServerError(ctx, "查询标签失败", "E3", err)
	} else if exists {
		return response.BadRequest(ctx, "标签已存在", nil)
	}

	tag := models.Tag{
		UserID: ctx.Value(models.UserID).(uint),
		Name:   req.Name,
	}
	if err := facades.Orm().Query().Create(&tag); err != nil {
		return response.InternalServerError(ctx, "创建标签失败", "E1", err)
	}

	return response.Ok(ctx, "创建成功", dto.TagItem{ID: tag.ID, Name: tag.Name})
}

// Destroy 删除标签
//
//	@Summary      删除标签
//	@Description  删除标签
//	@Tags         标签
//	@Param        id path int true "标签ID" example(1)
//	@Success 200 {object} dto.OkResponse[dto.EmptyData] "成功响应"
//	@Failure 400 {object} dto.BadRequestResponse "参数错误"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/tags/{id} [delete]
//	@Security     UserIDAuth
func (r *TagController) Destroy(ctx http.Context) http.Response {
	id := ctx.Request().RouteInt("id")
	var tag models.Tag
	if err := facades.Orm().Query().Where("id", id).First(&tag); err != nil {
		return response.NotFound(ctx, "标签不存在")
	}

	if _, err := facades.Orm().Query().Where("id", id).Delete(&tag); err != nil {
		return response.InternalServerError(ctx, "删除失败", "E1", err)
	}

	return response.Ok[any](ctx, "删除成功", http.Json{})
}
