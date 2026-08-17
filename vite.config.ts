import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/app/pichub/",
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  assetsInclude: ["**/*.svg", "**/*.csv"],
  publicDir: "./src/static",
  build: {
    outDir: "./dist/app/server/public",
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
