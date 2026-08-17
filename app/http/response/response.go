package response

import (
	"fmt"

	"github.com/goravel/framework/contracts/http"
)

// 响应数据类型
type response[T any] struct {
	Msg  string `json:"msg"`
	Data T      `json:"data"`
}

// 请求成功 - 200
func Ok[T any](ctx http.Context, msg string, data T) http.Response {
	return ctx.Response().Json(
		http.StatusOK,
		response[T]{
			Msg:  msg,
			Data: data,
		},
	)
}

// 参数错误 - 400
func BadRequest(ctx http.Context, msg string, data any) http.Response {
	return ctx.Response().Json(
		http.StatusBadRequest,
		http.Json{
			"msg":  msg,
			"data": data,
		},
	)
}

// 身份验证失败 - 401
func Unauthorized(ctx http.Context, code string) http.AbortableResponse {
	return ctx.Response().Json(
		http.StatusUnauthorized,
		http.Json{
			"msg": "身份验证失败[" + code + "]",
		},
	)
}

// 服务端错误 - 500
func InternalServerError(ctx http.Context, msg, code string, err error) http.Response {
	return ctx.Response().Json(
		http.StatusInternalServerError,
		http.Json{
			"msg": fmt.Sprintf("%s：%s[%s]", msg, err.Error(), code),
		},
	)
}

// 资源不存在 - 404
func NotFound(ctx http.Context, msg string) http.Response {
	return ctx.Response().Json(
		http.StatusNotFound,
		http.Json{
			"msg":  msg,
			"data": nil,
		},
	)
}
