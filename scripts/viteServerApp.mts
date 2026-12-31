import { existsSync } from "node:fs";
import { createRequestListener } from "@remix-run/node-fetch-server";
import type { Plugin } from "vite";
import { getPlatformProxy } from "wrangler";

/**
 * 開発サーバーで、API・ログインなど（`src/server/app.ts`）を動かす Vite のプラグイン。
 *
 * 本番では `src/worker.ts` が Workers で動かすが、開発サーバーは Node.js で動くため、`wrangler.toml` のバインディング
 * （手元の D1・R2 など）を wrangler から受け取って渡す。`src/worker.ts` だけにある処理（MCP・OAuth・送信元ごとの数の
 * 確認・定期実行）は動かない。確かめるときは `pnpm cf:preview` を使う（docs/deploy.md 参照）
 */
export function serverApp(): Plugin {
  return {
    name: "canshi:server-app",
    apply: "serve",
    async configureServer(server) {
      // Vite は `.env` を `process.env` に入れないため、サーバーの処理が読む設定（`MEDIA_*`）をここで読む
      if (existsSync(".env")) {
        process.loadEnvFile(".env");
      }
      const { env, ctx, dispose } = await getPlatformProxy<Env>();
      server.httpServer?.once("close", dispose);
      // 残しておいたハイライトは、Worker の版が同じあいだ使う。開発サーバーでは、カードを書き換えても版が変わらず、
      // 前のものが出てしまうため、版を渡さずに毎回求める
      const serverEnv = { ...env, CF_VERSION_METADATA: undefined };

      const { matchesPath, SERVER_PATHS } = (await server.ssrLoadModule(
        "/src/server/paths.ts",
      )) as typeof import("../src/server/paths");

      const handle = createRequestListener(
        async (request) => {
          // 変更したファイルを、読み直した後の応答から使うため、リクエストごとに読む（変わっていなければ、前のものを返す）
          const { createServer } = (await server.ssrLoadModule(
            "/src/server/app.ts",
          )) as typeof import("../src/server/app");
          return createServer({
            fetch: () => new Response("Not Found", { status: 404 }),
          }).fetch(request, serverEnv, ctx);
        },
        {
          onError(error) {
            server.config.logger.error(String(error));
          },
        },
      );
      server.middlewares.use((request, response, next) => {
        const { pathname } = new URL(request.url ?? "/", "http://localhost");
        if (matchesPath(pathname, SERVER_PATHS)) {
          handle(request, response);
        } else {
          next();
        }
      });
    },
  };
}
