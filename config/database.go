package config

import (
	"path/filepath"
	"strings"

	"pichub/app/facades"

	"github.com/goravel/framework/contracts/database/driver"
	sqlitefacades "github.com/goravel/sqlite/facades"
)

// sqliteDatabase 决定 sqlite 库文件的位置。
//
// 飞牛会注入 TRIM_PKGVAR（应用私有的持久目录，跨版本保留）；应用目录
// （$TRIM_APPDEST/server）在 fpk 升级时会被整体替换，库放里面会随升级丢掉，
// 所以有该变量时优先放到它下面。没注入（本地开发）或显式配了绝对路径时按原值使用。
func sqliteDatabase(pkgVar, name string) string {
	pkgVar = strings.TrimSpace(pkgVar)
	// Windows 上 filepath.IsAbs("/data/x.db") 为 false，补一个前缀判断
	if pkgVar == "" || filepath.IsAbs(name) || strings.HasPrefix(name, "/") {
		return name
	}

	return filepath.Join(filepath.Clean(pkgVar), name)
}

func init() {
	config := facades.Config()

	// TRIM_PKGVAR 由飞牛注入，本地开发时为空
	pkgVar, _ := config.Env("TRIM_PKGVAR", "").(string)
	dbName, _ := config.Env("DB_DATABASE", "pichub.db").(string)

	config.Add("database", map[string]any{
		// Default database connection name
		"default": config.Env("DB_CONNECTION", "sqlite"),
		// Database connections
		"connections": map[string]any{
			"sqlite": map[string]any{
				"database": sqliteDatabase(pkgVar, dbName),
				"prefix":   "",
				"singular": false,
				"via": func() (driver.Driver, error) {
					return sqlitefacades.Sqlite("sqlite")
				},
			},
		},
		// Pool configuration
		"pool": map[string]any{
			// Sets the maximum number of connections in the idle
			// connection pool.
			//
			// If MaxOpenConns is greater than 0 but less than the new MaxIdleConns,
			// then the new MaxIdleConns will be reduced to match the MaxOpenConns limit.
			//
			// If n <= 0, no idle connections are retained.
			"max_idle_conns": 10,
			// Sets the maximum number of open connections to the database.
			//
			// If MaxIdleConns is greater than 0 and the new MaxOpenConns is less than
			// MaxIdleConns, then MaxIdleConns will be reduced to match the new
			// MaxOpenConns limit.
			//
			// If n <= 0, then there is no limit on the number of open connections.
			"max_open_conns": 100,
			// Sets the maximum amount of time a connection may be idle.
			//
			// Expired connections may be closed lazily before reuse.
			//
			// If d <= 0, connections are not closed due to a connection's idle time.
			// Unit: Second
			"conn_max_idletime": 3600,
			// Sets the maximum amount of time a connection may be reused.
			//
			// Expired connections may be closed lazily before reuse.
			//
			// If d <= 0, connections are not closed due to a connection's age.
			// Unit: Second
			"conn_max_lifetime": 3600,
		},
		// Sets the threshold for slow queries in milliseconds, the slow query will be logged.
		// Unit: Millisecond
		"slow_threshold": 200,
		// Migration Repository Table
		//
		// This table keeps track of all the migrations that have already run for
		// your application. Using this information, we can determine which of
		// the migrations on disk haven't actually been run in the database.
		"migrations": map[string]any{
			"table": "migrations",
		},
	})
}
