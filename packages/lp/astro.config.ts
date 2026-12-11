import react from "@astrojs/react";
import { defineConfig } from "astro/config";
import { SITE_URL } from "./src/site";

// LP は Astro の静的出力（SSG）で dist/ に HTML を書き出し、Worker（wrangler.jsonc）の静的アセットとして配信する。
// ページの中身は React のコンポーネント（@canshi/shared の UI・CSS Modules を含む）で書き、client: の
// ディレクティブを付けずにビルド時に HTML にするだけにして、ページから JavaScript を読み込まない
export default defineConfig({
  site: SITE_URL,
  integrations: [react()],
  build: {
    // CSS を <style> に埋め込まず、外部のファイルにする。_headers の Content-Security-Policy で
    // インラインのスタイルを許可しないため
    inlineStylesheets: "never",
  },
  vite: {
    build: {
      // 小さな画像（アイコンの SVG など）も data: の URL にせず、ファイルとして書き出す。
      // favicon を data: にしないためと、_headers の Content-Security-Policy（img-src 'self'）のため
      assetsInlineLimit: 0,
    },
  },
});
