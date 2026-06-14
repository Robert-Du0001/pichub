package main

import (
	"log"
	"net/http"
	"os"
	"path/filepath"
)

func main() {
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		exePath, _ := os.Executable()
		rootDir := filepath.Dir(exePath)

		indexPath := filepath.Join(rootDir, "public", "index.html")

		indexData, err := os.ReadFile(indexPath)
		if err != nil {
			// 如果文件不存在，给个提示
			http.Error(w, "public/index.html 文件未找到，请检查路径", http.StatusNotFound)
			return
		}

		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		if _, err := w.Write(indexData); err != nil {
			http.Error(w, "服务器写入数据失败", http.StatusInternalServerError)
			return
		}
	})

	port := ":9999"
	log.Printf("服务已启动，请访问 http://localhost%s\n", port)
	if err := http.ListenAndServe(port, nil); err != nil {
		log.Fatal(err)
	}
}
