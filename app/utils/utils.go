package utils

import (
	"bytes"

	"github.com/disintegration/imaging"
)

// generateThumbnail 生成缩略图，限制最大边长为 maxEdge（单位 px），另一边等比缩放
func GenerateThumbnail(filePath string, maxEdge int) ([]byte, error) {
	img, err := imaging.Open(filePath)
	if err != nil {
		return nil, err
	}

	if img.Bounds().Dx() <= maxEdge && img.Bounds().Dy() <= maxEdge {
		return nil, nil
	}

	// 等比缩放，保证最长边不超过 maxEdge，使用 Lanczos 高质量算法
	thumb := imaging.Fit(img, maxEdge, maxEdge, imaging.Lanczos)

	var buf bytes.Buffer
	if err := imaging.Encode(&buf, thumb, imaging.JPEG, imaging.JPEGQuality(50)); err != nil {
		return nil, err
	}

	return buf.Bytes(), nil
}
