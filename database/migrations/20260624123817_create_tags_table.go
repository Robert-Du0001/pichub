package migrations

import (
	"github.com/goravel/framework/contracts/database/schema"

	"pichub/app/facades"
)

type M20260624123817CreateTagsTable struct{}

// Signature The unique signature for the migration.
func (r *M20260624123817CreateTagsTable) Signature() string {
	return "20260624123817_create_tags_table"
}

// Up Run the migrations.
func (r *M20260624123817CreateTagsTable) Up() error {
	if !facades.Schema().HasTable("tags") {
		return facades.Schema().Create("tags", func(table schema.Blueprint) {
			table.ID()
			table.String("name")
		})
	}

	return nil
}

// Down Reverse the migrations.
func (r *M20260624123817CreateTagsTable) Down() error {
	return facades.Schema().DropIfExists("tags")
}
