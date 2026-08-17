package main

import (
	"pichub/bootstrap"
)

// @Version 1.1
//
// @Title PicHub
//
// @Description 专为飞牛云打造的独立第三方素材与资料图片管理工具
//
// @Server http://127.0.0.1:3000/app/pichub/api 本地环境
//
// @SecurityScheme UserIDAuth apiKey header X-Trim-Userid 1000
//
// @Security UserIDAuth
func main() {
	app := bootstrap.Boot()

	app.Start()
}
