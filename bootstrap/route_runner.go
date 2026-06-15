package bootstrap

import (
	"fmt"
	"net"
	"os"

	"github.com/goravel/framework/contracts/config"
	"github.com/goravel/framework/contracts/foundation"
	"github.com/goravel/framework/contracts/route"
	"github.com/goravel/framework/support/color"
	"github.com/goravel/framework/support/str"
)

type SocketRouteRunner struct {
	config config.Config
	route  route.Route
}

func NewSocketRouteRunner(config config.Config, route route.Route) *SocketRouteRunner {
	return &SocketRouteRunner{
		config: config,
		route:  route,
	}
}

func (r *SocketRouteRunner) Signature() string {
	return "socket_route"
}

func (r *SocketRouteRunner) ShouldRun() bool {
	return r.route != nil && r.config.GetString("http.socket") != ""
}

func (r *SocketRouteRunner) Run() error {
	socketPath := r.config.GetString("http.socket")
	if socketPath == "" {
		return fmt.Errorf("socket path is empty")
	}

	// 如果 socket 文件已存在，先删除
	if _, err := os.Stat(socketPath); err == nil {
		if err := os.Remove(socketPath); err != nil {
			return fmt.Errorf("failed to remove existing socket file %s: %w", socketPath, err)
		}
	}

	listener, err := net.Listen("unix", socketPath)
	if err != nil {
		return fmt.Errorf("failed to listen on unix socket %s: %w", socketPath, err)
	}

	// 设置 socket 文件权限，允许其他用户访问
	if err := os.Chmod(socketPath, 0777); err != nil {
		return fmt.Errorf("failed to set permissions on socket file %s: %w", socketPath, err)
	}

	color.Green().Println("[HTTP] Listening on: " + str.Of(socketPath).Start("unix://").String())

	return r.route.Listen(listener)
}

func (r *SocketRouteRunner) Shutdown() error {
	return r.route.Shutdown()
}

// Ensure SocketRouteRunner implements foundation.Runner
var _ foundation.Runner = (*SocketRouteRunner)(nil)
