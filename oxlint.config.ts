import { defineConfig } from "oxlint";

export default defineConfig({
  plugins: ["react", "typescript", "oxc", "import"],
  rules: {
    "eslint/no-unused-vars": "error",
  },
  options: {
    maxWarnings: 10,
  },
});
