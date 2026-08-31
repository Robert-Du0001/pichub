# AGENTS.md

PicHub 图库 —— 飞牛云 (fnOS) 原生应用。后端 **Goravel v1.18（Go 1.25）+ SQLite**，前端 **Vite 8 / React 19 / TypeScript / Tailwind v4 / shadcn / React Query 5**。UI 文案与后端消息均为中文。

## 动手前必读的技能

- 编写/修改任何 Goravel 后端代码 → 先读 `.agents/skills/goravel-development/SKILL.md`
- 编写/修改 API 注解、重新生成 OpenAPI → 先读 `.agents/skills/go-swagger3/SKILL.md`
- 改了任何带 `@...` 注解的控制器/DTO 后，运行 `pnpm run swagger` 重新生成 `doc/openapi.yaml`

## 常用命令

| 目的          | 命令                                                    |
| ------------- | ------------------------------------------------------- |
| 后端编译检查  | `go build ./...`                                        |
| 后端开发运行  | `air` 或 `go run .`                                     |
| 数据库迁移    | `./artisan migrate`（Windows 用 `artisan.bat migrate`） |
| 前端开发      | `pnpm dev`（代理 `/app/pichub/api` → `localhost:3000`） |
| 前端构建      | `pnpm build`（`tsc -b && vite build`）                  |
| Lint / 格式化 | `pnpm lint` / `pnpm fmt`（oxlint / oxfmt）              |
| 生成 OpenAPI  | `pnpm run swagger`                                      |
| 打包发布      | `.\publish.ps1`（需 fnpack）                            |

> 前端改完务必跑 `pnpm lint` / `pnpm fmt`：oxlint 把未使用变量当 error，oxfmt 强制 import 排序、`import type` 用于纯类型导入。

## 架构

**后端（Go / Goravel）**

- 路由：`routes/api.go`（API，前缀 `app/pichub/api` + `middleware.Auth`）、`routes/web.go`（静态资源）
- 控制器 `app/http/controllers/`、DTO `app/http/dto/`、模型 `app/models/`、工具 `app/utils/`、统一响应 `app/http/response/response.go`
- 迁移 `database/migrations/`、配置 `config/*.go`、启动装配 `bootstrap/`
- 认证头式（非 JWT）：中间件读 `X-Trim-Userid` / `X-Trim-Isadmin` / `X-Trim-Username`，对新用户自动注册；`X-Trim-Userid: 0` 拒绝

**前端（React / TS）**

- 入口 `src/main.tsx`，全局状态与数据在 `src/App.tsx`
- API 客户端 `src/lib/api.ts`：`api.get/post/put/delete/download`；响应结构 `{msg, data}`（`ApiResponse<T>`）；**dev 下自动带 `X-Trim-Userid: 1000`**
- 组件 `src/components/`（页面组件、`dialogs/` 弹框、`ui/` shadcn 基础件），别名 `@/` → `src/`
- 类型 `src/types/*.ts`：snake_case 字段，对应后端 DTO
- 数据获取一律 React Query：查询 `useQuery` / `useInfiniteQuery`，写操作 `useMutation` + `queryClient.invalidateQueries(...)`；提示用 sonner `toast`；样式工具 `cn()`（`@/lib/utils`）+ shadcn CSS 变量类

## API 约定（硬规则）

- 响应统一走 `app/http/response` 的 `Ok(200)/BadRequest(400)/Unauthorized(401)/NotFound(404)/InternalServerError(500)`，**禁止返回裸 JSON**
- 控制器方法必须带 go-swagger3 注解（`@Title/@Description/@Param/@Success/@Failure/@Resource/@Route`），`@Route /pictures [GET]` 形式
- 请求绑定：`ctx.Request().Bind(&req)`；校验 `ctx.Request().Validate(...)` 失败 → `response.BadRequest`；DTO 字段带 go-swagger3 tag（`json/type/required/example/title`）
- **路由注册顺序硬规则**：字面量路由（`stats`、`batch/*`、`trash`）必须注册在 `{id}` 参数路由**之前**
- 用户数据隔离：`userID := ctx.Value(models.UserID).(uint)` + `scopes.User(userID)`

## 数据模型与文件存储要点

- **挂载目录存在 `folders` 表**：`path` 非空即挂载目录，`scan_layout` 1=树形 2=平铺；`users.config` 是遗留列（nullable、未使用）
- `pictures`：软删除（`deleted_at`）+ `starred` + `type` 枚举（1 jpg … 6 svg）；`picture_tag` 为 GORM many2many
- 图片磁盘由 `TRIM_DATA_SHARE_PATHS` 决定：设置时走 `Disk("root")`（src 存**绝对路径**，真实文件在 `<挂载>/data`），未设置走 `Disk("pictures")`（相对路径）
- 读写图片一律用 `utils.PictureDisk()` / `utils.PicturePath()`（按 src 是否绝对路径自动选盘）；扫描目录用 `utils.ScanFolder`（`facades.Storage().Disk(...).AllFiles(mountPath)` 递归取文件）

## 常见坑

- **Windows git worktree**（分支 `feat/v1.1.0`）：bash 的 `artisan` 脚本跑不了，用 `artisan.bat` / `artisan.ps1`
- `routes/web.go` 的静态路径基于 **CWD**：生产环境指向 `dist/app/server/public/`（vite outDir），不是源码 `public/` —— 不要"修复"它
- `pnpm run swagger` 依赖**全局安装** go-swagger3；`pnpm run apifox` 依赖 apifox CLI
- `.env`（gitignored）≠ `.env.example`：当前 `.env` 是 host:port 3000，`.env.example` 是 Unix socket（`APP_SOCKET`）
- `pichub.db` 在仓库根目录（gitignored）；`artisan migrate` / `migrate:refresh` 会直接改动它
