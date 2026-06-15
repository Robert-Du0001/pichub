import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";

function figmaAssetResolver() {
  return {
    name: "figma-asset-resolver",
    resolveId(id: string) {
      if (id.startsWith("figma:asset/")) {
        const filename = id.replace("figma:asset/", "");
        return path.resolve(__dirname, "src/assets", filename);
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), figmaAssetResolver()],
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
