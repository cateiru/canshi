import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";
import { composedCss } from "./scripts/viteComposedCss.mts";
import { graphiql } from "./scripts/viteGraphiql.mts";
import { serverApp } from "./scripts/viteServerApp.mts";

/**
 * 画面（React Router の SPA、`src/app`）のビルドと開発サーバー。設定は `react-router.config.ts` にもある。
 * `build/client` に書き出し、`wrangler.toml` の `[assets]` で静的なファイルとして配信する。
 * サーバー（`src/worker.ts`）は wrangler がビルドする
 */
export default defineConfig({
  plugins: [composedCss(), graphiql(), serverApp(), reactRouter()],
  resolve: { tsconfigPaths: true },
  // 画面に埋め込んでよい環境変数の名前
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  build: {
    // CSS は 1 つのファイルにまとめ、開発サーバーと同じ、読み込む順（部品 → 画面）に並べる。画面からの上書き（部品に渡す
    // `className`）は順番で決まるため、画面ごとに分けると、本番でだけ効かないことがある
    cssCodeSplit: false,
    rolldownOptions: {
      output: {
        // まとめるだけでは、JavaScript のファイルの分け方によって順番が入れ替わるため、CSS のモジュールも 1 つにする
        codeSplitting: { groups: [{ name: "css", test: /\.css$/ }] },
      },
    },
  },
  server: { port: 3000, strictPort: true, host: true },
  // 開発サーバーは、使っているパッケージを見つけるたびにまとめ直し、開いているページを読み直させる。
  // 画面を操作している途中（E2E など）に読み直されないよう、起動したときにすべての画面から探しておく
  optimizeDeps: { entries: ["src/app/**/*.tsx", "!**/*.test.tsx"] },
});
