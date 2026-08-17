package routes

import (
	"github.com/goravel/framework/contracts/http"

	"pichub/app/facades"
	"pichub/app/http/response"
)

func Web() {
	facades.Route().Get("app/pichub", func(ctx http.Context) http.Response {
		return ctx.Response().File("public/index.html")
	})

	facades.Route().Static("app/pichub/assets", "./public/assets")

	facades.Route().Fallback(func(ctx http.Context) http.Response {
		return response.NotFound(ctx, "资源不存在")
	})
}
