package migrations

import (
	"github.com/goravel/framework/contracts/database/schema"

	"pichub/app/facades"
)

type M20261214120000AddSortOrderToFoldersTable struct{}

// Signature The unique signature for the migration.
func (r *M20261214120000AddSortOrderToFoldersTable) Signature() string {
	return "20261214120000_add_sort_order_to_folders_table"
}

// Up Run the migrations.
func (r *M20261214120000AddSortOrderToFoldersTable) Up() error {
	if !facades.Schema().HasTable("folders") {
		return nil
	}

	// 已存在该列时不重复添加（保证迁移可重入）
	if facades.Schema().HasColumn("folders", "sort_order") {
		return nil
	}

	return facades.Schema().Table("folders", func(table schema.Blueprint) {
		// 同级排序值，默认 0；新建目录会写入同父级最大值 + 1
		table.Integer("sort_order").Default(0)
	})
}

// Down Reverse the migrations.
func (r *M20261214120000AddSortOrderToFoldersTable) Down() error {
	return facades.Schema().Table("folders", func(table schema.Blueprint) {
		table.DropColumn("sort_order")
	})
}
