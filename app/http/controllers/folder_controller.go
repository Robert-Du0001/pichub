package controllers

import (
	"pichub/app/facades"
	"pichub/app/http/dto"
	"pichub/app/http/response"
	"pichub/app/models"
	"pichub/app/scopes"

	"github.com/goravel/framework/contracts/http"
)

type FolderController struct {
	// Dependent services
}

func NewFolderController() *FolderController {
	return &FolderController{
		// Inject services
	}
}

// @Title 获取目录列表
//
// @Description 获取当前用户创建的目录列表
//
// @Success 200 object dto.OkResponse[[]FolderIndexResponseData] "成功响应"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 目录
//
// @Route /folders [GET]
func (r *FolderController) Index(ctx http.Context) http.Response {
	userID := ctx.Value(models.UserID).(uint)

	var res []dto.FolderIndexResponseData

	if err := facades.Orm().Query().Model(&models.Folder{}).
		Scopes(scopes.User(userID)).
		Get(&res); err != nil {
		return response.InternalServerError(ctx, "检索数据失败", "E1", err)
	}

	return response.Ok(ctx, "获取成功", res)
}

// @Title 添加目录
//
// @Description 添加目录
//
// @Param folder body dto.FolderStoreRequest true "创建目录的请求参数"
//
// @Success 200 object dto.OkResponse[interface{}] "成功响应"
//
// @Failure 400 object dto.BadRequestResponse "参数错误"
//
// @Failure 401 object dto.UnauthorizedResponse "鉴权失败"
//
// @Failure 500 object dto.InternalServerErrorResponse "服务端错误"
//
// @Resource 目录
//
// @Route /folders [POST]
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

	folder := models.Folder{
		UserID:   ctx.Value(models.UserID).(uint),
		Name:     req.Name,
		ParentID: req.ParentID,
	}

	if err := facades.Orm().Query().Create(&folder); err != nil {
		return response.InternalServerError(ctx, "检索数据失败", "E1", err)
	}

	return response.Ok[any](ctx, "创建成功", http.Json{})
}
