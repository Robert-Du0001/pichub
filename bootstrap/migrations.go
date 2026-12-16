package bootstrap

import (
	"pichub/database/migrations"

	"github.com/goravel/framework/contracts/database/schema"
)

func Migrations() []schema.Migration {
	return []schema.Migration{
		&migrations.M20260723064710CreateUsersTable{},
		&migrations.M20260723092441CreateFoldersTable{},
		&migrations.M20260727165207CreatePicturesTable{},
		&migrations.M20260727165544CreateTagsTable{},
		&migrations.M20260727165625CreatePictureTagTable{},
		&migrations.M20210101000001CreateJobsTable{},
		&migrations.M20260829120000CreateNotificationsTable{},
		&migrations.M20261214120000AddSortOrderToFoldersTable{},
	}
}
