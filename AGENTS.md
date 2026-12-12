# AGENTS.md

PicHub 图库 —— 飞牛云 (fnOS) 原生应用。后端 **Goravel v1.18.1（Go 1.25）+ SQLite**，前端 **Vite 8 / React 19 / TypeScript / Tailwind v4 / shadcn / React Query 5**。UI 文案与后端消息均为中文。

- **接口文档**：swag v2 + `swag-apifox` → `docs/openapi.yaml`（OpenAPI 3.1）。
- **前端类型**：tygo 从 `app/http/dto` 生成 `src/types/dto.ts`，前后端共用 DTO 类型名。

## 动手前必读的技能

- 编写/修改任何 Goravel 后端代码 → 先读 `.agents/skills/goravel-development/SKILL.md`
- 编写/修改 API 注解 → 用 **swag v2** 语法（见下方「OpenAPI」一节），生成器是 `swag-apifox`
- 改了任何带 `@...` 注解的控制器/DTO 后：`pnpm docs`；只改了 DTO 字段还要 `pnpm types`

## 常用命令

| 目的          | 命令                                                         |
| ------------- | ------------------------------------------------------------ |
| 后端编译检查  | `go build ./...`                                             |
| 后端开发运行  | `air` 或 `go run .`                                          |
| 数据库迁移    | `./artisan migrate`（Windows 用 `artisan.bat migrate`）      |
| 前端开发      | `pnpm dev`（代理 `/app/pichub/api` → `localhost:3000`）      |
| 前端构建      | `pnpm build`（`tsc -b && vite build`）                       |
| Lint / 格式化 | `pnpm lint` / `pnpm fmt`（oxlint / oxfmt）                   |
| 生成接口文档  | `pnpm docs`（`swag-apifox build` → `docs/openapi.yaml`）     |
| 生成前端类型  | `pnpm types`（`tygo generate` → `src/types/dto.ts`）         |
| 打包发布      | `.\publish.ps1`（需 fnpack；版本号取 `git describe --tags`） |

> 前端改完务必跑 `pnpm lint` / `pnpm fmt`：oxlint 把未使用变量当 error，oxfmt 强制 import 排序、`import type` 用于纯类型导入。
>
> **版本号统一来自 git tag**：`vite.config.ts` 用 `git describe --tags --abbrev=0` 取值注入
> `__APP_VERSION__`（用户信息页底部显示，有未提交改动会带 `-dirty`）；`publish.ps1` 用同一个值
> 命名产物 `dist/pichub-<version>.fpk`。
>
> **`dist/manifest` 的 `version` 永远保持占位值 `0.0.0`，不要手动改**：打包脚本第 5 步临时写成
> tag 版本、fnpack 打完在 `finally` 里一字不差地写回原文件，所以仓库这份不跟版本走、git 工作区
> 不产生 diff；真正的版本号只存在于 fpk 里。无 tag 时脚本回落 `v0.0.0` 并告警。
>
> **发版时同步更新两处更新记录**：`CHANGELOG.md`（仓库文档，给开发/用户看）和 `dist/manifest` 的
> `changelog`（应用中心「版本更新说明」，支持多行 `"""` 块、`·` 列表）。两者写的是同一批改动，
> 但 manifest 那份是**用户可读版**（去掉打包脚本、依赖升级这类开发细节）。

> `pnpm docs` 依赖全局安装的 `swag`（**必须是 v2**，v1 不支持 `--v3.1`）和 `swag-apifox`；`pnpm types` 依赖 `tygo`。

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
- 类型：`src/types/dto.ts` 由 tygo 生成（**勿手改**），前后端共用 DTO 类型名（`PictureIndexItem`、`FolderIndexResponseData`…）；前端专有的常量与联合类型在 `src/types/enums.ts`；需要收窄生成类型时（如通知的 `message`）在 `src/types/notification.ts` 里 `Omit<...> & {...}` 派生，不要复制一份字段
- 数据获取一律 React Query：查询 `useQuery` / `useInfiniteQuery`，写操作 `useMutation` + `queryClient.invalidateQueries(...)`；提示用 `@/components/ui/toast`（不是 sonner）；样式工具 `cn()`（`@/lib/utils`）+ shadcn CSS 变量类

## API 约定（硬规则）

- 响应统一走 `app/http/response` 的 `Ok(200)/BadRequest(400)/Unauthorized(401)/NotFound(404)/InternalServerError(500)`，**禁止返回裸 JSON**
- 请求绑定：`ctx.Request().Bind(&req)`；校验 `ctx.Request().Validate(...)` 失败 → `response.BadRequest`
- **路由注册顺序硬规则**：字面量路由（`stats`、`batch/*`、`trash`）必须注册在 `{id}` 参数路由**之前**
- 用户数据隔离：`userID := ctx.Value(models.UserID).(uint)` + `scopes.User(userID)`

### OpenAPI（swag v2 + swag-apifox）

- 生成：`pnpm docs` → `docs/openapi.yaml`；**不要手跑 `swag init`，也不要手改 yaml**——要改文档就回去改注解。
- 服务级注解在 `main.go` 的 `package` 之前：`@title` / `@version` / `@description` / `@servers.url` / `@securityDefinitions.apikey`。
- 处理器注解写在方法上方，格式 `//\t@Key value`（tab 缩进），顺序：
  `@Summary → @Description → @Tags → (@Accept / @Produce) → @Param → @Success / @Failure → @Router → @Security`。
- **路径写全**：`@Router /app/pichub/api/tags [get]`——`@Router` 不会自动带 `facades.Route().Prefix(...)` 的前缀。
- 类型引用必须带包前缀：`{object} dto.OkResponse[dto.PictureIndexResponseData]`；数组写 `{object} dto.OkResponse[[]dto.FolderIndexResponseData]`。
- **无数据的接口用 `dto.OkResponse[dto.EmptyData]`**（运行时 `data` 就是 `{}`）；别写 `any`，那会生成空 schema，Apifox 里显示成未知类型。
- 每个接口都写 `@Security UserIDAuth`——所有路由都在 `middleware.Auth` 之后。
- 二进制下载 / zip：`@Produce application/octet-stream` + `@Success 200 {string} string "..."`；SSE：`@Produce text/event-stream`。
- `@Param` 示例写 `example(1)`。**逗号分隔的字符串参数 swag 带不出 example**，把示例写进描述（如「多个用逗号分隔，如 1,2」）。
- 上传接口：`@Accept multipart/form-data` + `@Param image formData file true "..."`（`form` 是 go-swagger3 的写法，swag 只认 `formData`）。

### DTO 与前端类型（tygo）

- `app/http/dto` 是单一 package，也是 tygo 的唯一数据源。改完跑 `pnpm types`；`src/types/dto.ts` 是生成文件，**不要手改**。
- 标签只用这些：`json` / `form` / `type` / `validate:"required"` / `example` / `title` / `description` / `enums` / `maxLength` / `minimum` / `maxItems` / `format` / `swaggertype`。
- 必填写 `validate:"required"`。**不要再用 go-swagger3 的 `required:"true"`**，swag 不认。
- 枚举写在字段上：`enums:"1,2,3"`，同时把中文含义写进上方注释（`1-jpg，2-png…`），swag-apifox 会自动生成 `x-apifox-enum` 的中文标签。
- **不要用匿名嵌入**：tygo 会把嵌入生成成嵌套字段 `PictureIndexItem: {...}`，和真实 JSON（平铺）对不上；需要复用就复制字段并注明原因。
- **数组字段的示例用逗号分隔**（`example:"1,2"`），不要写方括号：swag 会把 `[1` 当整数解析失败，**整个模型被跳过、退化成空对象**。
- 新建模型的新属性别带 `minimum`：Apifox 同步脚本无法自动重建含该字段的属性，会整条跳过（`[schemas] 跳过 ...`）。用描述写「≥1」代替。
- 时间用 `carbon.Date` / `carbon.DateTime`（tygo 映射成 `string`，swag 侧加 `swaggertype:"string"`）；`*multipart.FileHeader` 映射成 `File`。
- 生成后自查：`openapi: 3.1.0`、paths 24 / operations 31 / schemas 71、无悬空 `$ref`。
- 生成完按 `swag-apifox-sync` 技能同步到 Apifox 项目 **9140494（图库）**；该技能有 sha256 守卫，同步阶段不要碰 `docs/openapi.yaml`。

## 数据模型与文件存储要点

- **挂载目录存在 `folders` 表**：`path` 非空即挂载目录，`scan_layout` 1=树形 2=平铺；`users.config` 是遗留列（nullable、未使用）
- `pictures`：软删除（`deleted_at`）+ `starred` + `type` 枚举（1 jpg … 6 svg）；`picture_tag` 为 GORM many2many
- 图片磁盘由 `TRIM_DATA_SHARE_PATHS` 决定：设置时走 `Disk("root")`（src 存**绝对路径**，真实文件在 `<挂载>/data`），未设置走 `Disk("pictures")`（相对路径）
- 读写图片一律用 `utils.PictureDisk()` / `utils.PicturePath()`（按 src 是否绝对路径自动选盘）；扫描目录用 `utils.ScanFolder`（`facades.Storage().Disk(...).AllFiles(mountPath)` 递归取文件）
- **sqlite 库在飞牛上放 `TRIM_PKGVAR`**（`config/database.go` 的 `sqliteDatabase()`）：应用目录
  （`$TRIM_APPDEST/server`）在升级 fpk 时会被整体替换，库放里面会随升级丢掉。有该变量时把
  `.env` 里的相对文件名拼成 `$TRIM_PKGVAR/pichub.db`；本地开发没有该变量，仍是仓库根目录的 `pichub.db`；
  显式配绝对路径的不动。
- **旧库迁移全部在 `cmd/upgrade_init` 里，`cmd/main` 里没有迁移代码**。2026-12-11 在真机实测过升级链路：
  升级是「先卸载旧包、再装新包」，但**卸载只清包内文件**，运行期生成的 `target/server/pichub.db`
  会留在原地；新包解到 `/vol1/appcenter-downloads/.manual-install-*/payload/`，由**新包的**
  `upgrade_init` 执行（日志 `script=.../payload/cmd`）——这时旧库还在、读得到。等文件铺上去旧库才消失，
  所以 `start` 里再迁毫无意义，`main` 只做 start/stop/status，别再往里加迁移逻辑。
- `upgrade_init` 自己做完整件事：先 `main stop` → 读 `.env` 的 `DB_DATABASE` 定库名 →
  只在「PKGVAR 没库、程序目录有库」时动作 → 复制到 `.migrating` 临时名 → 有 `sqlite3` 就
  `PRAGMA integrity_check` → `mv` 落位 → 在 `$TRIM_PKGVAR/backup/` 留一份带版本号的备份 →
  `chown` 回 `$TRIM_USERNAME`（脚本 root 跑、应用以 `package` 跑）。失败 `exit 1` **中止升级**，
  用户留在旧版本、数据完好。
- **这段迁移是一次性的**：新装就不再往程序目录写库，等 1.1.0 → 1.2.0 的用户都升完，`upgrade_init`
  可以整段删回 `exit 0`。
- **怎么判断迁移有没有生效**：看 `$TRIM_PKGVAR/info.log`。成功的样子（实测）：
  `[upgrade_init] script=.../payload/cmd old=1.1.0 new=1.1.1`（当时测试包的版本号）→
  `migrated database: <target>/server/pichub.db -> <PKGVAR>/pichub.db (backup: ...)` →
  `database in place: ...`，启动日志是 `Nothing to migrate`（说明库结构完整，没有重建表）。
  出现 `no legacy database at ...` 才是异常：说明旧库没留到 init 阶段，得改成发布说明要求用户先备份。
- `$TRIM_PKGVAR` 在卸载/升级时**都会保留**，所以库搬过去之后不存在"卸载丢数据"的问题；
  唯一会丢的是旧布局（库躺在程序目录里）。

## 常见坑

- **Windows git worktree**（分支 `feat/v1.1.0`）：bash 的 `artisan` 脚本跑不了，用 `artisan.bat` / `artisan.ps1`
- `routes/web.go` 的静态路径基于 **CWD**：生产环境指向 `dist/app/server/public/`（vite outDir），不是源码 `public/` —— 不要"修复"它
- `pnpm docs` 用的 `swag` 必须是 **v2**（`swaggo/swag/v2`）；装成 v1 会产出 Swagger 2.0 且不认 `--v3.1`
- `src/types/dto.ts`、`docs/openapi.yaml` 都是**产物**：前者 tygo 生成、后者 swag 生成，改需求时改源头（DTO / 注解），别改产物
- `.env`（gitignored）≠ `.env.example`：当前 `.env` 是 host:port 3000，`.env.example` 是 Unix socket（`APP_SOCKET`）
- `pichub.db` 在仓库根目录（gitignored）；`artisan migrate` / `migrate:refresh` 会直接改动它
