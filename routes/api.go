package routes

import (
	"github.com/goravel/framework/contracts/route"

	"pichub/app/facades"
	"pichub/app/http/controllers"
	"pichub/app/http/middleware"
)

func Api() {
	pictureController := controllers.NewPictureController()
	folderController := controllers.NewFolderController()
	tagController := controllers.NewTagController()

	facades.Route().Prefix("app/pichub/api").Middleware(middleware.Auth()).
		Group(func(router route.Router) {
			router.Prefix("folders").Group(func(router route.Router) {
				router.Get("", folderController.Index)
				router.Post("", folderController.Store)
			})

			router.Prefix("tags").Group(func(router route.Router) {
				router.Get("", tagController.Index)
				router.Post("", tagController.Store)
				router.Delete("{id}", tagController.Destroy)
			})

			router.Prefix("pictures").Group(func(router route.Router) {
				router.Get("", pictureController.Index)
				router.Get("stats", pictureController.Stats)
				router.Get("{id}/file", pictureController.File)
				router.Get("{id}/thumbnail", pictureController.Thumbnail)
				router.Put("{id}/star", pictureController.ToggleStar)
				router.Put("{id}", pictureController.Update)
				router.Delete("{id}", pictureController.Destroy)
				router.Post("", pictureController.Store)

				router.Get("trash", pictureController.Trash)
				router.Put("{id}/restore", pictureController.Restore)
				router.Delete("{id}/force", pictureController.ForceDelete)
				router.Delete("trash", pictureController.EmptyTrash)
			})
		})
}
