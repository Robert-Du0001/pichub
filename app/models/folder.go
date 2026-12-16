package models

// ScanLayoutType 扫描布局类型
type ScanLayoutType uint

const (
	ScanLayoutTree = iota + 1 // 按原文件目录布局
	ScanLayoutFlat            // 平铺扫描
)

// Folder 目录
type Folder struct {
	ID uint `gorm:"primaryKey" json:"id"`
	// 所属用户ID
	UserID uint `json:"user_id"`
	// 父级目录
	ParentID uint `json:"parent_id" form:"parent_id"`
	// 目录名
	Name string `json:"name"`
	// 挂载路径（非空表示该目录为挂载目录）
	Path string `json:"path"`
	// 扫描布局（1-按原文件目录布局，2-平铺扫描）
	ScanLayout ScanLayoutType `json:"scan_layout"`
	// 同级排序值，越小越靠前（只在同一父级目录内比较）
	SortOrder int `gorm:"column:sort_order" json:"sort_order"`
}

// CollectDescendantIds 递归收集目录及其所有后代目录的 ID
func CollectDescendantPathMap(folders []*Folder, parentId uint) map[string]uint {
	result := make(map[string]uint)

	children := make(map[uint][]*Folder)

	// 构建父子关系
	for _, f := range folders {
		children[f.ParentID] = append(children[f.ParentID], f)
	}

	var walk func(parentID uint, parentPath string)

	walk = func(parentID uint, parentPath string) {
		for _, folder := range children[parentID] {

			path := folder.Name
			if parentPath != "" {
				path = parentPath + "/" + folder.Name
			}

			result[path] = folder.ID

			walk(folder.ID, path)
		}
	}

	// 如果需要包含传入目录本身
	for _, f := range folders {
		if f.ID == parentId {
			result[f.Name] = f.ID
			walk(f.ID, f.Name)
			break
		}
	}

	return result
}
