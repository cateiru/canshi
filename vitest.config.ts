import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(dirname, "./src") },
      // Vitest は graphql の `development` 向けのファイルを、Pothos・Yoga（Node.js が読み込む）は通常のファイルを選ぶ。
      // graphql が 2 つになると「from another module or realm」で失敗するため、Node.js が選ぶものに揃える
      {
        find: /^graphql$/,
        replacement: path.resolve(dirname, "./node_modules/graphql/index.mjs"),
      },
    ],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.mts"],
    exclude: ["e2e/**"],
  },
});
