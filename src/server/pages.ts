import type { PageHandler } from "./app";

/**
 * 画面（`build/client`）のファイルを返す。画面はほとんどの場合 Worker を通らずに配信され（`wrangler.toml` の
 * `[assets]`）、ここに届くのは、ファイルがなかったときと、サーバーの経路に当てはまらなかったときだけ。
 *
 * 見つからないときの応答を、Cloudflare の設定（`not_found_handling`）に任せずにここで作るのは、存在しないファイルにも
 * `public/_headers` が効くため。デプロイの切り替わりの途中で新しい版の JavaScript がまだ見つからなかったときに、
 * 見つからなかったことをブラウザが 1 年覚えてしまう
 */
export const pages: PageHandler = {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (response.status !== 404) {
      return response;
    }
    if (!request.headers.get("Accept")?.includes("text/html")) {
      return new Response("Not Found", {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }
    // 画面の HTML は、どの URL でも同じもの。中身は `src/app/not-found.tsx` がブラウザで描く
    const page = await env.ASSETS.fetch(new URL("/", request.url));
    return new Response(page.body, {
      status: 404,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  },
};
