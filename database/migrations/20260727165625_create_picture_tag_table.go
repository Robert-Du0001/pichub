package migrations

import (
	"github.com/goravel/framework/contracts/database/schema"

	"pichub/app/facades"
)

type M20260727165625CreatePictureTagTable struct{}

// Signature The unique signature for the migration.
func (r *M20260727165625CreatePictureTagTable) Signature() string {
	return "20260727165625_create_picture_tag_table"
}

// Up Run the migrations.
func (r *M20260727165625CreatePictureTagTable) Up() error {
	if !facades.Schema().HasTable("picture_tag") {
		return facades.Schema().Create("picture_tag", func(table schema.Blueprint) {
			table.BigInteger("picture_id")
			table.BigInteger("tag_id")

			// 如果删除了某张图片或某个标签，中间表里对应的绑定关系会自动被物理销毁，防止产生脏数据
			table.Foreign("picture_id").References("id").On("pictures").CascadeOnDelete()
			table.Foreign("tag_id").References("id").On("tags").CascadeOnDelete()
		})
	}

	return nil
}

// Down Reverse the migrations.
func (r *M20260727165625CreatePictureTagTable) Down() error {
	return facades.Schema().DropIfExists("picture_tag")
}
