Clear-Host
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "🚀 开始构建 PicHub (图库) 极简一体化流水线" -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan

# 0. 读取 git 版本号：发布包版本 = 当前提交最近的 tag
#    vite.config.ts 把它编译成 __APP_VERSION__（用户信息页底部显示），
#    第 5 步临时写进 dist/manifest，第 7 步用它给 fpk 命名
Write-Host "`n[0/7] 🏷️  正在读取 git 版本号..." -ForegroundColor Yellow

function Get-ManifestValue([string]$path, [string]$key, [string]$fallback) {
    if (!(Test-Path $path)) { return $fallback }
    $text = [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)
    $m = [regex]::Match($text, "(?m)^[ \t]*$key[ \t]*=[ \t]*(\S+)")
    if ($m.Success) { return $m.Groups[1].Value }
    return $fallback
}

$manifestPath = Join-Path (Get-Location) "dist\manifest"
$appName = Get-ManifestValue $manifestPath "appname" "pichub"

$gitTag = (git describe --tags --abbrev=0 2>$null)
if ([string]::IsNullOrWhiteSpace($gitTag)) {
    $appVersion = "v0.0.0"
    Write-Host "⚠️  没有找到 git tag，版本号回落为 v0.0.0（打 tag 后重新打包即可）" -ForegroundColor DarkYellow
} else {
    $appVersion = $gitTag
    # 有未提交改动时标注 -dirty：避免把「含本地改动」的包当成正式版
    # （排除构建产物：dist/app/server 是编译输出，*.fpk 是上次的包）
    $dirty = (git status --porcelain 2>$null |
        Where-Object { $_ -notmatch 'dist/app/server' -and $_ -notmatch '\.fpk$' })
    if ($dirty) { $appVersion = "$appVersion-dirty" }
    Write-Host "✅ 版本号：$appVersion" -ForegroundColor Green
}
$env:APP_VERSION = $appVersion

# 1. 前端打包
Write-Host "`n[1/7] 📦 正在编译 React 前端代码..." -ForegroundColor Yellow
pnpm run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ 前端打包失败，终止后续流程！" -ForegroundColor Red
    exit $LASTEXITCODE
}
Write-Host "✅ 前端打包成功！" -ForegroundColor Green

# 2. 准备 Go 编译环境
Write-Host "`n[2/7] ⚙️  正在配置 Go 跨平台环境 (Linux/AMD64)..." -ForegroundColor Yellow
$env:CGO_ENABLED="0"
$env:GOOS="linux"
$env:GOARCH="amd64"

# 确保 dist/app/server 目录存在，防止 Go 找不到输出路径
if (!(Test-Path "dist/app/server")) {
    New-Item -ItemType Directory -Force -Path "dist/app/server" | Out-Null
}
Write-Host "✅ 编译环境配置完成！" -ForegroundColor Green

# 3. 后端全静态编译，直接送入 dist
Write-Host "`n[3/7] 🔨 正在全静态编译 Go 后端服务..." -ForegroundColor Yellow
go build -o dist/app/server/main .
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Go 后端编译失败，终止后续流程！" -ForegroundColor Red
    exit $LASTEXITCODE
}
Write-Host "✅ Go 后端编译成功！产物已直接输出至 dist/app/server/main" -ForegroundColor Green

# 4. 复制 .env 配置文件
Write-Host "`n[4/7] 📄 正在复制 .env 配置文件..." -ForegroundColor Yellow
$envTarget = "dist/app/server"
if (!(Test-Path $envTarget)) {
    New-Item -ItemType Directory -Force -Path $envTarget | Out-Null
}
Copy-Item -Path ".env.example" -Destination "$envTarget\.env" -Force
Write-Host "✅ .env 配置文件已复制至 $envTarget\.env" -ForegroundColor Green

# 5. 把 tag 版本「临时」写进 dist/manifest
#    fnOS 清单里的版本号平时保持占位值（0.0.0），发布时才用 tag 填；打完包原样还原，
#    这样仓库里的 dist/manifest 永远不跟着版本走，git 工作区不会多出 diff
Write-Host "`n[5/7] 🏷️  正在把版本号写入 dist/manifest..." -ForegroundColor Yellow
$manifestVersion = $appVersion -replace '^v', '' -replace '-dirty$', ''
$manifestText = [System.IO.File]::ReadAllText($manifestPath, [System.Text.Encoding]::UTF8)
# 记下原文与占位版本，打包结束后要一字不差地写回去
$manifestOriginal = $manifestText
$placeholderMatch = [regex]::Match($manifestText, '(?m)^[ \t]*version[ \t]*=[ \t]*(\S*)')
$manifestPlaceholder = if ($placeholderMatch.Success) { $placeholderMatch.Groups[1].Value } else { "0.0.0" }
# (?m) 多行 + 只吃等号右边的非空白字符：缩进、行尾空白、CRLF 与其它字段都原样保留
$manifestUpdated = [regex]::Replace($manifestText, '(?m)^([ \t]*version[ \t]*=[ \t]*)\S*', '${1}' + $manifestVersion)
# 不能用 Set-Content -Encoding UTF8（会加 BOM），显式按 UTF-8 无 BOM 写回
[System.IO.File]::WriteAllText($manifestPath, $manifestUpdated, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "✅ manifest version 临时写成 $manifestVersion（打包后还原为 $manifestPlaceholder）" -ForegroundColor Green

# 6. 触发飞牛原生打包（无论成败，finally 里都把 manifest 还原成占位版本）
Write-Host "`n[6/7] 📦 正在切换到 dist 目录调用 fnpack 构建安装包..." -ForegroundColor Yellow
if (!(Test-Path "dist")) {
    [System.IO.File]::WriteAllText($manifestPath, $manifestOriginal, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "❌ 未发现 'dist' 目录，请检查打包路径！" -ForegroundColor Red
    exit 1
}

$currentDir = Get-Location
$fnpackStatus = 1
try {
    Set-Location "dist"
    fnpack build
    $fnpackStatus = $LASTEXITCODE
} finally {
    Set-Location $currentDir
    # 包已经打好（版本号在 fpk 里了），仓库里这份保持占位版本，工作区不产生 diff
    [System.IO.File]::WriteAllText($manifestPath, $manifestOriginal, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "✅ manifest 已还原为占位版本（$manifestPlaceholder）" -ForegroundColor Green
}

if ($fnpackStatus -ne 0) {
    Write-Host "❌ fnpack 打包失败，请检查 dist 目录下的 manifest / cmd / config 等配置是否正确！" -ForegroundColor Red
    exit $fnpackStatus
}

# 7. 产物带上版本号，避免不同版本的包互相覆盖
Write-Host "`n[7/7] 🏷️  正在按版本号重命名安装包..." -ForegroundColor Yellow
$rawFpk = "dist\$appName.fpk"
$versionedFpk = "dist\$appName-$manifestVersion.fpk"

if (-not (Test-Path $rawFpk)) {
    Write-Host "❌ 没找到 fnpack 产物 $rawFpk" -ForegroundColor Red
    exit 1
}
Move-Item -Path $rawFpk -Destination $versionedFpk -Force
Write-Host "✅ 安装包：$versionedFpk（appname=$appName version=$manifestVersion）" -ForegroundColor Green

# 清掉本次注入的构建变量，避免同一会话里再跑 pnpm build 时沿用旧版本号
Remove-Item Env:\APP_VERSION -ErrorAction SilentlyContinue

# 大功告成
Write-Host "`n=============================================" -ForegroundColor Green
Write-Host "🎉 🎉 恭喜！打包流水线全流程完成！" -ForegroundColor Green
Write-Host "📦 最终生成的安装包：$versionedFpk" -ForegroundColor Magenta
Write-Host "=============================================" -ForegroundColor Green