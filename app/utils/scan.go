package utils

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"strconv"

	"path/filepath"
	"strings"

	"pichub/app/facades"
	"pichub/app/models"

	"github.com/goravel/framework/support/carbon"
	"github.com/goravel/framework/support/collect"
	"github.com/goravel/framework/support/str"
)

var (
	// ErrPictureFileNotFound 图片文件不存在或不是普通文件
	ErrPictureFileNotFound = errors.New("图片文件不存在")
	// ErrPictureNotInMount 文件不在当前用户的任何挂载目录内
	ErrPictureNotInMount = errors.New("该图片不在图库的挂载目录中")
	// ErrPictureTypeNotSupport 文件扩展名不是支持的图片格式
	ErrPictureTypeNotSupport = errors.New("不支持的图片格式")
)

// ScanFolder 扫描单个挂载目录并导入其中的图片，返回导入的图片数量
// layout: "tree" 在对应目录下按原目录布局建子目录；"flat" 直接导入对应目录
// onProgress 每处理一个文件回调一次（processed 已处理文件数，imported 已导入图片数），可为 nil
func ScanFolder(userID uint, baseFolder models.Folder, onProgress func(processed, imported int)) (int, error) {
	// 获取目录下的所有下级目录
	var allFolders []*models.Folder
	var ids []uint
	if err := facades.Orm().Query().Where("user_id", userID).Find(&allFolders); err != nil {
		return 0, err
	}
	pathMap := models.CollectDescendantPathMap(allFolders, baseFolder.ID)
	ids = collect.Values(pathMap)

	// 每个父级下新目录的排序值从已有最大值 + 1 开始，扫描出的目录保持原目录顺序
	nextSort := make(map[uint]int, len(allFolders))
	for _, f := range allFolders {
		if f.SortOrder+1 > nextSort[f.ParentID] {
			nextSort[f.ParentID] = f.SortOrder + 1
		}
	}

	// 获取扫描目录中已存在图片，避免重复导入
	existing := map[string]bool{}
	var pictures []models.Picture
	if err := facades.Orm().Query().
		Where("user_id", userID).
		Where("folder_id", ids).
		Find(&pictures); err == nil {
		for _, p := range pictures {
			existing[p.Src] = true
		}
	}

	imported := 0
	processed := 0

	err := filepath.WalkDir(baseFolder.Path, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}

		subPath := filepath.ToSlash(strings.Replace(path, baseFolder.Path, baseFolder.Name, 1))

		// 目录
		if d.IsDir() {
			// 按目录布局：在对应目录下递归创建子目录
			if baseFolder.ScanLayout == models.ScanLayoutTree {
				if _, ok := pathMap[subPath]; !ok {
					// 如果没有目录记录则创建
					dirName := str.Of(subPath).AfterLast("/").String()
					parentID := pathMap[str.Of(subPath).BeforeLast("/").String()]
					folder := models.Folder{
						UserID:    userID,
						Name:      dirName,
						ParentID:  parentID,
						Path:      path,
						SortOrder: nextSort[parentID],
					}
					if err := facades.Orm().Query().Create(&folder); err != nil {
						return err
					}
					nextSort[parentID]++
					pathMap[subPath] = folder.ID
				}
			}

			return nil
		}

		// 文件：无论是否导入都计为已处理，并上报进度
		processed++
		if onProgress != nil {
			onProgress(processed, imported)
		}

		// 已添加过的文件则忽略
		if existing[path] {
			return nil
		}

		ext := strings.ToLower(filepath.Ext(path))
		picType := models.PictureTypeFromExt(ext)
		if picType == 0 {
			return nil
		}

		// 文件大小与修改时间
		fileSize := uint(0)
		modTime := carbon.Now()
		if fi, err := os.Stat(path); err == nil {
			fileSize = uint(fi.Size())
			modTime = carbon.FromStdTime(fi.ModTime())
		}

		// 生成缩略图（小图或 svg 直接用原图）
		folderID := baseFolder.ID
		if baseFolder.ScanLayout == models.ScanLayoutTree {
			dir := str.Of(subPath).BeforeLast("/").String()
			folderID = pathMap[dir]
		}
		if _, err := createPictureRecord(userID, folderID, path, ext, picType, fileSize, modTime); err != nil {
			return err
		}
		existing[path] = true
		imported++

		return nil
	})

	if err != nil {
		return 0, err
	}

	return imported, nil
}

// createPictureRecord 为磁盘上已有的图片文件生成缩略图并写入图片记录
func createPictureRecord(userID, folderID uint, path, ext string, picType models.PictureType, fileSize uint, modTime *carbon.Carbon) (*models.Picture, error) {
	// 生成缩略图（小图或 svg 直接用原图）
	thumbSrc := path
	storage := facades.Storage().Disk("pictures")
	counter := 0
	storageRoot := strconv.FormatUint(uint64(userID), 10)
	if fileSize >= 10*1024 && ext != ".svg" {
		if data, err := GenerateThumbnail(path, 200); err == nil && data != nil {
			nameWithoutExt := strings.TrimSuffix(filepath.Base(path), ext)
			nameWithoutExt = filepath.Join(storageRoot, nameWithoutExt)
			thumbSrc = nameWithoutExt + "_thumb.jpg"
			for storage.Exists(thumbSrc) {
				thumbSrc = fmt.Sprintf("%s(%d)_thumb.jpg", nameWithoutExt, counter)
				counter++
			}
			_ = storage.Put(thumbSrc, string(data))
		}
	}

	picture := models.Picture{
		UserID:       userID,
		FolderID:     folderID,
		Src:          path,
		ThumbnailSrc: thumbSrc,
		Title:        strings.TrimSuffix(filepath.Base(path), ext),
		Date:         carbon.Date{Carbon: modTime},
		Size:         fileSize,
		Type:         picType,
	}
	if err := facades.Orm().Query().Create(&picture); err != nil {
		return nil, err
	}

	return &picture, nil
}

// ImportPictureFile 按绝对路径导入单张图片（供飞牛文件打开方式使用）。
// 仅允许导入当前用户挂载目录内的图片；按挂载目录的扫描布局归入对应图库目录。
func ImportPictureFile(userID uint, filePath string) (*models.Picture, error) {
	filePath = filepath.Clean(filePath)
	ext := strings.ToLower(filepath.Ext(filePath))
	picType := models.PictureTypeFromExt(ext)
	if picType == 0 {
		return nil, ErrPictureTypeNotSupport
	}

	fi, err := os.Stat(filePath)
	if err != nil || fi.IsDir() {
		return nil, ErrPictureFileNotFound
	}

	// 找到包含该文件的挂载目录（可能嵌套，取路径最深的那个）
	var folders []*models.Folder
	if err := facades.Orm().Query().
		Where("user_id", userID).
		Where("path != ?", "").
		Find(&folders); err != nil {
		return nil, err
	}

	var base *models.Folder
	var basePath string
	for _, f := range folders {
		p := filepath.Clean(f.Path)
		if filePath != p && strings.HasPrefix(filePath, p+string(os.PathSeparator)) {
			if base == nil || len(p) > len(basePath) {
				base = f
				basePath = p
			}
		}
	}
	if base == nil {
		return nil, ErrPictureNotInMount
	}

	folderID, err := ensureFolderForFile(userID, *base, filepath.Dir(filePath))
	if err != nil {
		return nil, err
	}

	return createPictureRecord(userID, folderID, filePath, ext, picType, uint(fi.Size()), carbon.FromStdTime(fi.ModTime()))
}

// ensureFolderForFile 按原目录布局（tree）的挂载目录，确保文件所在目录在目录树中存在，返回最末级目录 ID
func ensureFolderForFile(userID uint, base models.Folder, dir string) (uint, error) {
	basePath := filepath.Clean(base.Path)
	if base.ScanLayout != models.ScanLayoutTree || dir == basePath {
		return base.ID, nil
	}

	rel, err := filepath.Rel(basePath, dir)
	if err != nil || rel == "." || strings.HasPrefix(rel, "..") {
		return base.ID, nil
	}

	parentID := base.ID
	current := basePath
	for _, seg := range strings.Split(filepath.ToSlash(rel), "/") {
		if seg == "" || seg == "." {
			continue
		}
		current = filepath.Join(current, seg)

		var folder models.Folder
		if err := facades.Orm().Query().
			Where("user_id", userID).
			Where("path", current).
			FirstOrFail(&folder); err == nil {
			parentID = folder.ID
			continue
		}

		// 新目录接在同级目录的排序末尾
		var siblings []models.Folder
		_ = facades.Orm().Query().
			Where("user_id", userID).
			Where("parent_id", parentID).
			Find(&siblings)
		nextSort := 0
		for _, s := range siblings {
			if s.SortOrder+1 > nextSort {
				nextSort = s.SortOrder + 1
			}
		}

		folder = models.Folder{
			UserID:    userID,
			ParentID:  parentID,
			Name:      seg,
			Path:      current,
			SortOrder: nextSort,
		}
		if err := facades.Orm().Query().Create(&folder); err != nil {
			return 0, err
		}
		parentID = folder.ID
	}

	return parentID, nil
}
