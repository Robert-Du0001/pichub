import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { execSync } from "node:child_process";
import path from "path";
import { defineConfig } from "vite";

/**
 * 应用版本号（构建期常量 `__APP_VERSION__`，显示在「用户信息」页底部），按优先级回落：
 *
 * 1. `APP_VERSION` —— `publish.ps1` 从 `git describe --tags` 取到后注入（发布包用这个，
 *    有未提交改动时还会带 `-dirty`）
 * 2. `GITHUB_REF_NAME` —— 将来接 GitHub Actions 时由 tag 触发的 workflow 自带
 * 3. `git describe --tags --abbrev=0` —— 本地 `pnpm dev` / `pnpm build` 时兜底
 * 4. `v0.0.0` —— 不是 git 仓库 / 一个 tag 都没有 / 没装 git
 */
function resolveAppVersion(): string {
  const injected = (
    process.env.APP_VERSION ||
    process.env.GITHUB_REF_NAME ||
    ""
  ).trim();
  if (injected) return injected;

  try {
    const tag = execSync("git describe --tags --abbrev=0", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    if (tag) return tag;
  } catch {
    // 静默回落：没有 git、没有 tag 都不该让构建失败
  }

  return "v0.0.0";
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/app/pichub/",
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  assetsInclude: ["**/*.svg", "**/*.csv"],
  publicDir: "./src/static",
  build: {
    outDir: "./dist/app/server/public",
    emptyOutDir: true,
  },
  define: {
    // 版本号在构建期被替换成字面量，运行时读不到 process.env
    __APP_VERSION__: JSON.stringify(resolveAppVersion()),
  },
  server: {
    proxy: {
      // 代理到后端服务，并处理跨域
      "^/app/pichub/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
});
