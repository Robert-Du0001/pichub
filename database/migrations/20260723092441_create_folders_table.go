package migrations

import (
	"github.com/goravel/framework/contracts/database/schema"

	"pichub/app/facades"
)

type M20260723092441CreateFoldersTable struct{}

// Signature The unique signature for the migration.
func (r *M20260723092441CreateFoldersTable) Signature() string {
	return "20260723092441_create_folders_table"
}

// Up Run the migrations.
func (r *M20260723092441CreateFoldersTable) Up() error {
	if !facades.Schema().HasTable("folders") {
		return facades.Schema().Create("folders", func(table schema.Blueprint) {
			table.ID()
			table.BigInteger("user_id")
			table.String("name")
			table.BigInteger("parent_id")
			table.String("path")
			table.TinyInteger("scan_layout")

			table.Foreign("user_id").References("id").On("users").CascadeOnDelete()
		})
	}

	return nil
}

// Down Reverse the migrations.
func (r *M20260723092441CreateFoldersTable) Down() error {
	return facades.Schema().DropIfExists("folders")
}
