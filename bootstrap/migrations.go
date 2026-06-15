package bootstrap

import (
	"github.com/goravel/framework/contracts/database/schema"
	"pichub/database/migrations"
)

func Migrations() []schema.Migration {
	return []schema.Migration{
		&migrations.M20260624121402CreateFoldersTable{},
		&migrations.M20260624122017CreatePicturesTable{},
		&migrations.M20260624123817CreateTagsTable{},
		&migrations.M20260624123852CreatePictureTagTable{},
	}
}
