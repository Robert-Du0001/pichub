package migrations

import (
	"github.com/goravel/framework/contracts/database/schema"

	"pichub/app/facades"
)

type M20260727165207CreatePicturesTable struct{}

// Signature The unique signature for the migration.
func (r *M20260727165207CreatePicturesTable) Signature() string {
	return "20260727165207_create_pictures_table"
}

// Up Run the migrations.
func (r *M20260727165207CreatePicturesTable) Up() error {
	if !facades.Schema().HasTable("pictures") {
		return facades.Schema().Create("pictures", func(table schema.Blueprint) {
			table.ID()
			table.BigInteger("user_id")
			table.BigInteger("folder_id")
			table.String("src")
			table.String("thumbnail_src") // 缩略图
			table.String("title")
			table.UnsignedTinyInteger("type") // 图片类型
			table.Date("date")
			table.BigInteger("size")
			table.Boolean("starred").Default(false)
			table.TimestampTz("deleted_at").Nullable()
			table.TimestampsTz()

			table.Foreign("user_id").References("id").On("users").CascadeOnDelete()
		})
	}

	return nil
}

// Down Reverse the migrations.
func (r *M20260727165207CreatePicturesTable) Down() error {
	return facades.Schema().DropIfExists("pictures")
}
