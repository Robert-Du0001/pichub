package migrations

import (
	"github.com/goravel/framework/contracts/database/schema"

	"pichub/app/facades"
)

type M20260723064710CreateUsersTable struct{}

// Signature The unique signature for the migration.
func (r *M20260723064710CreateUsersTable) Signature() string {
	return "20260723064710_create_users_table"
}

// Up Run the migrations.
func (r *M20260723064710CreateUsersTable) Up() error {
	if !facades.Schema().HasTable("users") {
		return facades.Schema().Create("users", func(table schema.Blueprint) {
			table.ID()
			table.String("fn_id")
			table.Jsonb("config").Nullable()
			table.TimestampsTz()

			table.Unique("fn_id")
		})
	}

	return nil
}

// Down Reverse the migrations.
func (r *M20260723064710CreateUsersTable) Down() error {
	return facades.Schema().DropIfExists("users")
}
