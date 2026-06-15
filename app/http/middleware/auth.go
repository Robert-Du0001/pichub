package middleware

import (
	"github.com/goravel/framework/contracts/http"
)

func Auth() http.Middleware {
	return func(ctx http.Context) {
		// userid := ctx.Request().Header("X-Trim-Userid")
		// isAdmin := ctx.Request().Header("X-Trim-Isadmin")
		// username := ctx.Request().Header("X-Trim-Username")

		ctx.Request().Next()
	}
}
