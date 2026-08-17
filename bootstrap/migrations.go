package bootstrap

import (
	"github.com/goravel/framework/contracts/database/schema"

	"pichub/database/migrations"
)

func Migrations() []schema.Migration {
	return []schema.Migration{
		&migrations.M20260723064710CreateUsersTable{},
		&migrations.M20260723092441CreateFoldersTable{},
		&migrations.M20260727165207CreatePicturesTable{},
		&migrations.M20260727165544CreateTagsTable{},
		&migrations.M20260727165625CreatePictureTagTable{},
	}
}
