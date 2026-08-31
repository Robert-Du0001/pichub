package migrations

import (
	"github.com/goravel/framework/contracts/database/schema"

	"pichub/app/facades"
)

type M20260829120000CreateNotificationsTable struct{}

// Signature The unique signature for the migration.
func (r *M20260829120000CreateNotificationsTable) Signature() string {
	return "20260829120000_create_notifications_table"
}

// Up Run the migrations.
func (r *M20260829120000CreateNotificationsTable) Up() error {
	if !facades.Schema().HasTable("notifications") {
		return facades.Schema().Create("notifications", func(table schema.Blueprint) {
			table.ID()
			table.UnsignedBigInteger("user_id")
			table.UnsignedTinyInteger("type")   // 通知类型：1=scan
			table.UnsignedTinyInteger("status") // 状态：1=running 2=success 3=failed
			table.Jsonb("message")              // 通知内容（JSON 对象）
			table.TimestampsTz()

			table.Index("user_id")
		})
	}

	return nil
}

// Down Reverse the migrations.
func (r *M20260829120000CreateNotificationsTable) Down() error {
	return facades.Schema().DropIfExists("notifications")
}
