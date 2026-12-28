/**
 * サーバー（`./app.ts`）が応答するパス。`*` は、`/` を含むすべての文字に当てはまる。ほかのパスは、画面の静的なファイルを
 * 返す。開発サーバー（`scripts/viteServerApp.mts`）と、本番の配信の設定（`wrangler.toml` の `run_worker_first`）で使う
 */
export const SERVER_PATHS = [
  "/api",
  "/api/*",
  "/media",
  "/media/*",
  "/calendar",
  "/calendar/*",
  "/login/start",
  "/login/app",
  "/login/callback",
  "/login/development",
  "/invitations/*/inviter-icon",
  "/unsubscribe/*/one-click",
];

/** パスが、`SERVER_PATHS` などの `*` を含むパスのどれかに当てはまるか */
export function matchesPath(pathname: string, patterns: readonly string[]) {
  return patterns.some((pattern) =>
    new RegExp(`^${pattern.split("*").map(RegExp.escape).join(".*")}$`).test(
      pathname,
    ),
  );
}

/**
 * 画面を置かず、サーバー（`./app.ts`）だけが応答するパス（そのパスと、その下のパス）。当てはまる処理がなければ、
 * 画面には渡さずに 404 にする
 */
const SERVER_ONLY_PATHS = ["/api", "/media", "/calendar"];

/** 画面ではなく、サーバーだけが応答するパスかどうか */
export function isServerOnlyPath(pathname: string): boolean {
  return SERVER_ONLY_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

/**
 * 静的なファイルより先に、Worker（`src/worker.ts`）が応答するパス。`SERVER_PATHS` と、Worker にだけある MCP・OAuth。
 * `wrangler.toml` の `run_worker_first` と同じにする（`./delivery.test.ts` で確かめている）
 */
export const WORKER_PATHS = [
  ...SERVER_PATHS,
  "/mcp",
  "/mcp/*",
  "/oauth/*",
  "/.well-known/*",
];
