# PicHub (图库) - 飞牛私有云原生应用

PicHub 是一款专为飞牛云 (fnOS) 打造的独立第三方素材与资料图片管理工具。主打高性能、轻量化，旨在补充原生相册在生产力素材（如 GIF 动图控制、PSD/AI 设计源文件解析）管理上的痛点。

## 📦 项目依赖说明

本项目后端基于 **Goravel** 框架构建，前端基于 **Vite 8 + React 19 + Tailwind v4 + shadcn/ui** 构建，以原生 Native 应用形式直接运行于飞牛底层 Debian 系统中。

## 🛠️ 开发与打包指南

在正式发布或打包前，请确保你已经安装并配置好了飞牛官方的打包工具 `fnpack`。

如果尚未安装 `fnpack` 命令行工具，请前往飞牛开发者官网下载并配置：
🔗 [飞牛应用打包工具文档与下载](https://developer.fnnas.com/docs/cli/fnpack)

```powershell
# 使用打包脚本打包
.\publish.ps1
```
