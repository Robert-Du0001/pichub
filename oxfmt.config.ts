import { defineConfig } from "oxfmt";

export default defineConfig({
  printWidth: 80,
  sortImports: {
    newlinesBetween: false,
    groups: [
      "type-import",
      ["value-builtin", "value-external"],
      "type-internal",
      "value-internal",
      ["type-parent", "type-sibling", "type-index"],
      ["value-parent", "value-sibling", "value-index"],
      "unknown",
    ],
  },
  // src/types/dto.ts 由 tygo 生成，格式化它只会和 `pnpm types` 反复拉扯
  ignorePatterns: ["dist/**", "src/types/dto.ts"],
});
