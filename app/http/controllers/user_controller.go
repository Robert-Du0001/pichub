package controllers

import (
	"strconv"

	"pichub/app/facades"
	"pichub/app/http/dto"
	"pichub/app/http/response"
	"pichub/app/models"

	"github.com/goravel/framework/contracts/http"
)

type UserController struct{}

func NewUserController() *UserController {
	return &UserController{}
}

// Show 获取用户信息
//
//	@Summary      获取用户信息
//	@Description  获取当前用户的信息
//	@Tags         用户
//	@Success 200 {object} dto.OkResponse[dto.UserShowResponseData] "成功响应"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/user [get]
//	@Security     UserIDAuth
func (r *UserController) Show(ctx http.Context) http.Response {
	fnUser := ctx.Value(models.FnUser).(models.FnUserHeaderT)

	val, err := strconv.ParseUint(fnUser.UserID, 10, 0)
	if err != nil {
		return response.InternalServerError(ctx, "转换userID失败", "E1", err)
	}
	userID := uint(val)

	var user models.User

	if err := facades.Orm().Query().Where("fn_id", userID).First(&user); err != nil {
		return response.InternalServerError(ctx, "检索数据失败", "E1", err)
	}

	return response.Ok(ctx, "获取成功", dto.UserShowResponseData{
		UserID:   userID,
		IsAdmin:  fnUser.IsAdmin == "true",
		UserName: fnUser.UserName,
	})
}
