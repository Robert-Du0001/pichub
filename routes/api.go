package routes

import (
	"time"

	"github.com/goravel/framework/contracts/route"
	gorgin "github.com/goravel/gin"

	"pichub/app/facades"
	"pichub/app/http/controllers"
	"pichub/app/http/middleware"
)

// sseRequestTimeout 全局 http.request_timeout（秒），用于排除全局 Timeout 中间件时保持一致
func sseRequestTimeout() time.Duration {
	return time.Duration(facades.Config().GetInt("http.request_timeout", 3)) * time.Second
}

func Api() {
	userController := controllers.NewUserController()
	folderController := controllers.NewFolderController()
	pictureController := controllers.NewPictureController()
	tagController := controllers.NewTagController()
	notificationController := controllers.NewNotificationController()

	facades.Route().Prefix("app/pichub/api").Middleware(&middleware.Auth{}).
		Group(func(router route.Router) {
			router.Get("user", userController.Show)

			// 通知（字面量路由，置于其它参数路由之前）
			router.Get("notifications", notificationController.Index)
			router.Delete("notifications", notificationController.DestroyAll)
			// SSE 流式接口必须排除两个会缓冲响应的全局中间件：
			// - Timeout（gin-contrib/timeout 的 timeout.Writer 会把输出缓存，handler 未在超时内返回就不发出 → SSE 永远收不到）
			// - Response（BodyWriter 同样吞流）
			// 排除后 Writer() 才直接写底层连接，流式输出正常
			router.Get("notifications/stream", notificationController.Stream).
				WithoutMiddleware(gorgin.Timeout(sseRequestTimeout())).
				WithoutMiddleware(gorgin.ResponseMiddleware())

			router.Prefix("folders").Group(func(router route.Router) {
				router.Get("", folderController.Index)
				router.Post("", folderController.Store)
				router.Post("mounts", folderController.StoreMount)
				router.Delete("mounts/{id}", folderController.DestroyMount)
				router.Post("{id}/scan", folderController.Scan)
				// 字面量路由必须在 {id} 之前
				router.Put("sort", folderController.Sort)
				router.Put("{id}", folderController.Update)
				router.Delete("{id}", folderController.Destroy)
			})

			router.Prefix("tags").Group(func(router route.Router) {
				router.Get("", tagController.Index)
				router.Post("", tagController.Store)
				router.Delete("{id}", tagController.Destroy)
			})

			router.Prefix("pictures").Group(func(router route.Router) {
				router.Get("", pictureController.Index)
				router.Get("stats", pictureController.Stats)
				router.Get("by-path", pictureController.ByPath)
				router.Get("file-by-path", pictureController.FileByPath)
				router.Post("edit-by-path", pictureController.EditByPath)
				router.Post("batch/download", pictureController.BatchDownload)
				router.Put("batch/star", pictureController.BatchStar)
				router.Put("batch/unstar", pictureController.BatchUnstar)
				router.Put("batch/move", pictureController.BatchMove)
				router.Delete("batch", pictureController.BatchDestroy)
				router.Get("{id}/file", pictureController.File)
				router.Get("{id}/thumbnail", pictureController.Thumbnail)
				router.Post("{id}/edit", pictureController.Edit)
				router.Put("{id}", pictureController.Update)
				router.Put("{id}/star", pictureController.ToggleStar)
				router.Get("trash", pictureController.Trash)
				router.Delete("{id}", pictureController.Destroy)
				router.Post("", pictureController.Store)
				router.Delete("trash", pictureController.EmptyTrash)
				router.Delete("{id}/force", pictureController.ForceDelete)
				router.Put("{id}/restore", pictureController.Restore)
			})
		})
}
