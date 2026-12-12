# PicHub（图库）

PicHub 是专为飞牛 NAS 打造的轻量级图片管理应用，把散落在共享目录里的图片整理成有层级的图库：目录、标签、收藏、回收站一应俱全。图片原件始终留在你自己的存储里，不复制、不改名、不搬动。

## 功能说明

- 目录管理：多级目录树，可新建、重命名、删除，图片列表里直接显示下级目录。
- 挂载扫描：把已有的图片目录挂载进来，按树形或平铺方式扫描入库，只记索引、不动文件。
- 多视图浏览：网格（平铺）与列表两种视图，可缩略图预览、进入大图查看。
- 图片查看：滚轮缩放、旋转，查看尺寸 / 大小 / 格式 / 日期等信息。
- 标签与收藏：一张图可打多个标签，支持关键字与标签组合筛选，按日期 / 名称 / 大小排序。
- 批量操作：批量收藏、移动、删除、打包下载（zip）。
- 回收站：删除先进回收站，可恢复、彻底删除或一键清空。
- 多用户隔离：通过飞牛统一网关识别当前用户，目录与图片按用户隔离。
- 轻量原生：Go + SQLite 单进程运行，不依赖 Docker，也不需要额外的数据库。

## 数据与存储

| 数据 | 位置 | 说明 |
| --- | --- | --- |
| 图片原件 | 飞牛共享目录（`TRIM_DATA_SHARE_PATHS/data`）或挂载目录 | 上传的图片按用户 ID 分目录存放；挂载目录里的图片保持原路径 |
| 数据库 | `$TRIM_PKGVAR/pichub.db` | 应用私有数据目录，升级与卸载都不会被清掉 |

关于升级的一点说明：1.1.0 及更早版本的数据库放在应用安装目录（`$TRIM_APPDEST/server/`），升级安装包时会被覆盖导致图库数据（标签、目录、收藏等索引）丢失。自 1.2.0 起数据库改到跨版本保留的 `TRIM_PKGVAR`，`cmd/upgrade_init` 会在升级前自动迁移旧库，并在 `$TRIM_PKGVAR/backup/` 留一份带版本号的备份。

## 技术栈

- 后端：Goravel v1.18（Go 1.25）+ SQLite，原生 Native 应用，直接跑在飞牛底层 Debian 上
- 前端：Vite 8 + React 19 + TypeScript + Tailwind v4 + shadcn（Base UI）+ React Query 5
- 接口文档：swag v2 + swag-apifox → `docs/openapi.yaml`（OpenAPI 3.1）
- 前端类型：tygo 从 `app/http/dto` 生成 `src/types/dto.ts`，前后端共用 DTO 类型名

## 本地开发

```sh
pnpm install

# 后端（非飞牛环境没有 TRIM_* 变量，数据库落在仓库根目录的 pichub.db）
./artisan migrate        # Windows: artisan.bat migrate
go run .                 # 或 air

# 前端（代理 /app/pichub/api → localhost:3000）
pnpm dev
```

常用命令：

| 目的 | 命令 |
| --- | --- |
| 后端编译检查 | `go build ./...` |
| 生成接口文档 | `pnpm docs` |
| 生成前端类型 | `pnpm types` |
| Lint / 格式化 | `pnpm lint` / `pnpm fmt` |

## 打包发布

需要飞牛官方打包工具 `fnpack`（[文档与下载](https://developer.fnnas.com/docs/cli/fnpack)）。

```powershell
.\publish.ps1
```

- 版本号取自 `git describe --tags`（有未提交改动会带 `-dirty`，仅用于前端展示），打包前请先打 tag
- 产物为 `dist/pichub-<version>.fpk`
- `dist/manifest` 里的 `version` 固定是占位值 `0.0.0`，打包时临时替换、结束自动还原，**不要手动改**

## 相关链接

- [项目文档](https://code-stardust.top/projects/pichub)
