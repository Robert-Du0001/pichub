// main PicHub 后端接口
//
//	@title       PicHub API
//	@version     1.2.0
//	@description 专为飞牛云 (fnOS) 打造的独立第三方素材与资料图片管理工具。
//	@description 所有 JSON 接口都在 /app/pichub/api 下；请求需带飞牛注入的身份请求头。
//
//	@servers.url         http://127.0.0.1:3000
//	@servers.description 本地开发
//
//	@securityDefinitions.apikey UserIDAuth
//	@in                         header
//	@name                       X-Trim-Userid
//	@description                飞牛网关注入的用户 ID；X-Trim-Userid: 0 视为未登录并被拒绝
package main

import (
	"pichub/bootstrap"
)

func main() {
	app := bootstrap.Boot()

	app.Start()
}
