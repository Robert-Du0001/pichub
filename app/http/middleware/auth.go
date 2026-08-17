package middleware

import (
	"pichub/app/facades"
	"pichub/app/http/response"
	"pichub/app/models"

	"github.com/goravel/framework/contracts/http"
)

type Auth struct{}

func (m *Auth) Signature() string {
	return "Auth"
}

func (m *Auth) Handle(ctx http.Context) {
	FnUserHeader := models.FnUserHeaderT{
		UserID:   ctx.Request().Header("X-Trim-Userid", "0"),
		IsAdmin:  ctx.Request().Header("X-Trim-Isadmin", "false"),
		UserName: ctx.Request().Header("X-Trim-Username", ""),
	}

	if FnUserHeader.UserID == "0" {
		_ = response.Unauthorized(ctx, "E1").Abort()
		return
	}

	var user models.User

	// 判断此用户是否已存在，若不存在则自动注册
	if err := facades.Orm().Query().
		Where("fn_id", FnUserHeader.UserID).
		FirstOrCreate(&user, &models.User{FnID: FnUserHeader.UserID}); err != nil {
		_ = response.Unauthorized(ctx, "E2").Abort()
		return
	}

	ctx.WithValue(models.FnUser, FnUserHeader)
	ctx.WithValue(models.UserID, user.ID)

	ctx.Request().Next()
}
