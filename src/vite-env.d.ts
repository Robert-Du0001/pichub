/// <reference types="vite/client" />

/**
 * 构建期注入的版本号，来自 git tag（见 vite.config.ts 的 define / publish.ps1 的 APP_VERSION）。
 * 本地开发与构建都会替换成字面量，例如 "v1.2.0" 或 "v1.2.0-dirty"。
 */
declare const __APP_VERSION__: string;
