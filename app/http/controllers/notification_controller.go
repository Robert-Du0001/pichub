package controllers

import (
	"encoding/json"
	"fmt"
	"time"

	"pichub/app/facades"
	"pichub/app/http/dto"
	"pichub/app/http/response"
	"pichub/app/models"
	"pichub/app/scopes"

	"github.com/goravel/framework/contracts/http"
)

type NotificationController struct {
	// Dependent services
}

func NewNotificationController() *NotificationController {
	return &NotificationController{
		// Inject services
	}
}

// Index 通知列表
//
//	@Summary      通知列表
//	@Description  获取当前用户最近的通知列表
//	@Tags         通知
//	@Success 200 {object} dto.OkResponse[[]dto.NotificationResponseData] "成功响应"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/notifications [get]
//	@Security     UserIDAuth
func (r *NotificationController) Index(ctx http.Context) http.Response {
	userID := ctx.Value(models.UserID).(uint)

	var notifications []models.Notification
	if err := facades.Orm().Query().
		Scopes(scopes.User(userID)).
		OrderByDesc("id").
		Limit(20).
		Get(&notifications); err != nil {
		return response.InternalServerError(ctx, "获取通知失败", "E1", err)
	}

	return response.Ok(ctx, "获取成功", toNotificationResponse(notifications))
}

// DestroyAll 清空通知
//
//	@Summary      清空通知
//	@Description  清空当前用户的全部通知
//	@Tags         通知
//	@Success 200 {object} dto.OkResponse[dto.EmptyData] "成功响应"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/notifications [delete]
//	@Security     UserIDAuth
func (r *NotificationController) DestroyAll(ctx http.Context) http.Response {
	userID := ctx.Value(models.UserID).(uint)

	if _, err := facades.Orm().Query().
		Where("user_id", userID).
		Delete(&models.Notification{}); err != nil {
		return response.InternalServerError(ctx, "清空通知失败", "E1", err)
	}

	return response.Ok[any](ctx, "已清空", http.Json{})
}

// Stream 通知实时推送（SSE）
//
//	@Summary      通知实时推送（SSE）
//	@Description  通过 Server-Sent Events 实时推送当前用户的通知。连接建立后立即推送一次通知快照，之后每秒推送一次（event: scan，data 为 {msg,data:[...]}）
//	@Tags         通知
//	@Produce      text/event-stream
//	@Success      200 {string} string "事件流：event: scan / data: {msg,data:[...]}"
//	@Failure 401 {object} dto.UnauthorizedResponse "鉴权失败"
//	@Failure 500 {object} dto.InternalServerErrorResponse "服务端错误"
//	@Router       /app/pichub/api/notifications/stream [get]
//	@Security     UserIDAuth
func (r *NotificationController) Stream(ctx http.Context) http.Response {
	userID := ctx.Value(models.UserID).(uint)

	// 注意：本路由已在 routes/api.go 排除了全局 Timeout 与 Response 中间件，
	// 否则 writer 会被 timeout.Writer/BodyWriter 缓冲，SSE 收不到数据。
	ctx.Response().Header("Content-Type", "text/event-stream")
	ctx.Response().Header("Cache-Control", "no-cache")
	ctx.Response().Header("Connection", "keep-alive")
	// X-Accel-Buffering: nginx 网关默认会缓冲代理响应，SSE 是长连接流式响应，
	// 缓冲会导致推送延迟/卡顿。此响应头让 nginx 对该响应不缓冲、逐帧转发；
	// 非 nginx 环境（直连/Vite 代理）会被忽略，无副作用。
	ctx.Response().Header("X-Accel-Buffering", "no")

	writeEvent := func() error {
		var notifications []models.Notification
		if err := facades.Orm().Query().
			Scopes(scopes.User(userID)).
			OrderByDesc("id").
			Limit(20).
			Get(&notifications); err != nil {
			return err
		}

		payload, err := json.Marshal(map[string]any{
			"msg":  "",
			"data": toNotificationResponse(notifications),
		})
		if err != nil {
			return err
		}

		if _, err := fmt.Fprintf(ctx.Response().Writer(), "event: scan\ndata: %s\n\n", payload); err != nil {
			return err
		}
		ctx.Response().Flush()
		return nil
	}

	// 连接建立后立即推送一次快照
	if err := writeEvent(); err != nil {
		return nil
	}

	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			if err := writeEvent(); err != nil {
				return nil
			}
		}
	}
}

// toNotificationResponse 模型转响应 DTO（message 为解析后的 JSON 对象）
func toNotificationResponse(notifications []models.Notification) []dto.NotificationResponseData {
	res := make([]dto.NotificationResponseData, 0, len(notifications))
	for _, n := range notifications {
		msg := map[string]any{}
		if n.Message != "" {
			_ = json.Unmarshal([]byte(n.Message), &msg)
		}

		res = append(res, dto.NotificationResponseData{
			ID:        n.ID,
			Type:      uint(n.Type),
			Status:    uint(n.Status),
			Message:   msg,
			CreatedAt: n.CreatedAt.ToDateTimeString(),
			UpdatedAt: n.UpdatedAt.ToDateTimeString(),
		})
	}

	return res
}
