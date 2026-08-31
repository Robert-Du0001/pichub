package jobs

import (
	"encoding/json"
	"time"

	"pichub/app/facades"
	"pichub/app/models"
	"pichub/app/utils"
)

type ScanFolder struct {
}

// Signature The name and signature of the job.
func (receiver *ScanFolder) Signature() string {
	return "scan_folder"
}

// scanMessage 组装 scan 类型通知的 message（JSON 对象）
func scanMessage(folder models.Folder, extra map[string]any) string {
	msg := map[string]any{
		"folder_id":   folder.ID,
		"folder_name": folder.Name,
	}
	for k, v := range extra {
		msg[k] = v
	}
	data, _ := json.Marshal(msg)
	return string(data)
}

// Handle Execute the job.
func (receiver *ScanFolder) Handle(args ...any) error {
	userID := args[0].(uint)
	folderID := args[1].(uint)

	// 获取目录信息
	var folder models.Folder
	if err := facades.Orm().Query().
		Where("id", folderID).
		Where("user_id", userID).
		FindOrFail(&folder); err != nil {
		return err
	}

	// 登记扫描通知，供前端 SSE 实时查看进度
	notification := models.Notification{
		UserID:  userID,
		Type:    models.NotificationTypeScan,
		Status:  models.NotificationStatusRunning,
		Message: scanMessage(folder, nil),
	}
	if err := facades.Orm().Query().Create(&notification); err != nil {
		return err
	}

	// 节流更新进度：最多每 200ms 写一次库，避免大目录产生海量 UPDATE
	lastWrite := time.Now()
	updateProgress := func(processed, imported int) {
		if time.Since(lastWrite) < 200*time.Millisecond {
			return
		}
		lastWrite = time.Now()
		_, _ = facades.Orm().Query().Model(&models.Notification{}).
			Where("id", notification.ID).
			Update(map[string]any{
				"message": scanMessage(folder, map[string]any{
					"processed": processed,
					"imported":  imported,
				}),
			})
	}

	imported, err := utils.ScanFolder(userID, folder, updateProgress)
	if err != nil {
		_, _ = facades.Orm().Query().Model(&models.Notification{}).
			Where("id", notification.ID).
			Update(map[string]any{
				"status":  models.NotificationStatusFailed,
				"message": scanMessage(folder, map[string]any{"error": err.Error()}),
			})
		return err
	}

	// 扫描完成，写入最终状态与导入数量
	_, _ = facades.Orm().Query().Model(&models.Notification{}).
		Where("id", notification.ID).
		Update(map[string]any{
			"status":  models.NotificationStatusSuccess,
			"message": scanMessage(folder, map[string]any{"imported": imported}),
		})

	return nil
}
