package routes

import (
	"github.com/goravel/framework/contracts/route"

	"pichub/app/facades"
	"pichub/app/http/controllers"
	"pichub/app/http/middleware"
)

func Api() {
	userController := controllers.NewUserController()
	folderController := controllers.NewFolderController()
	pictureController := controllers.NewPictureController()
	tagController := controllers.NewTagController()

	facades.Route().Prefix("app/pichub/api").Middleware(&middleware.Auth{}).
		Group(func(router route.Router) {
			router.Get("user", userController.Show)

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
