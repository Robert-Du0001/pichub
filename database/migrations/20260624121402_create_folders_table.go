package migrations

import (
	"github.com/goravel/framework/contracts/database/schema"

	"pichub/app/facades"
)

type M20260624121402CreateFoldersTable struct{}

// Signature The unique signature for the migration.
func (r *M20260624121402CreateFoldersTable) Signature() string {
	return "20260624121402_create_folders_table"
}

// Up Run the migrations.
func (r *M20260624121402CreateFoldersTable) Up() error {
	if !facades.Schema().HasTable("folders") {
		return facades.Schema().Create("folders", func(table schema.Blueprint) {
			table.ID()
			table.String("name")
			table.BigInteger("parent_id")
			table.TimestampsTz()
		})
	}

	return nil
}

// Down Reverse the migrations.
func (r *M20260624121402CreateFoldersTable) Down() error {
	return facades.Schema().DropIfExists("folders")
}
