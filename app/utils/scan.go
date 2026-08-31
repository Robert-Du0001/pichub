package utils

import (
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
					folder := models.Folder{
						UserID:   userID,
						Name:     dirName,
						ParentID: pathMap[str.Of(subPath).BeforeLast("/").String()],
						Path:     path,
					}
					if err := facades.Orm().Query().Create(&folder); err != nil {
						return err
					}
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

		folderID := baseFolder.ID
		if baseFolder.ScanLayout == models.ScanLayoutTree {
			dir := str.Of(subPath).BeforeLast("/").String()
			folderID = pathMap[dir]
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
