import { getCloudflareContext } from "@opennextjs/cloudflare";
import { createServer } from "@/server/app";

/**
 * `next dev` で、API・ログインなど（`src/server/app.ts`）を動かすための橋渡し。`next dev` は `src/worker.ts` を
 * 通らないため、`next.config.ts` の `rewrites` でここに送る。拡張子の `dev.ts` は `next dev` だけが読み、
 * 本番のビルドには入らない。Next.js をやめるとき（#1037）に消す
 */
const server = createServer({
  fetch: () => new Response("Not Found", { status: 404 }),
});

function handler(request: Request) {
  const { env, ctx } = getCloudflareContext();
  return server.fetch(request, env as Env, ctx as ExecutionContext);
}

export {
  handler as DELETE,
  handler as GET,
  handler as PATCH,
  handler as POST,
  handler as PUT,
};
