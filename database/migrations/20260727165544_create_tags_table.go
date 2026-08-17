package migrations

import (
	"github.com/goravel/framework/contracts/database/schema"

	"pichub/app/facades"
)

type M20260727165544CreateTagsTable struct{}

// Signature The unique signature for the migration.
func (r *M20260727165544CreateTagsTable) Signature() string {
	return "20260727165544_create_tags_table"
}

// Up Run the migrations.
func (r *M20260727165544CreateTagsTable) Up() error {
	if !facades.Schema().HasTable("tags") {
		return facades.Schema().Create("tags", func(table schema.Blueprint) {
			table.ID()
			table.BigInteger("user_id")
			table.String("name")

			table.Foreign("user_id").References("id").On("users").CascadeOnDelete()
		})
	}

	return nil
}

// Down Reverse the migrations.
func (r *M20260727165544CreateTagsTable) Down() error {
	return facades.Schema().DropIfExists("tags")
}
