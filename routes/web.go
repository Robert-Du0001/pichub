package routes

import (
	"pichub/app/facades"

	"github.com/goravel/framework/contracts/http"
)

func Web() {
	facades.Route().Get("app/pichub", func(ctx http.Context) http.Response {
		return ctx.Response().File("public/index.html")
	})

	facades.Route().Static("app/pichub/assets", "./public/assets")
}
