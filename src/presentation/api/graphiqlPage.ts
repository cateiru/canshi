import {
  API_GRAPHQL_PATH,
  API_INTROSPECTION_PATH,
} from "@/domain/api/endpoint";

/** GraphiQL のファイルを配信している URL（`scripts/viteGraphiql.mts`） */
const ASSETS = "/graphiql";

// エディターの幅に収まるよう、行を短くする
const DEFAULT_QUERY = `# CANSHI の API を試せます。
#
# 1. 下の Headers の canshi_xxxx を、
#    発行した API トークンに書き換えます
# 2. 右の ▶ を押します
#
# 使える項目は、左の本のマークから見られます。
# mutation を実行すると、記録が変わります。

{
  cats {
    id
    name
  }
}
`;

/**
 * GraphiQL を描くスクリプト。
 *
 * - トークンはブラウザに保存しない（`shouldPersistHeaders`）。既定では、localStorage に残る
 * - ログインの Cookie は送らない。API はトークンだけで認証する
 * - 使える項目の一覧は、トークンなしで読めるファイルから読む。トークンを入れる前から、補完と説明が使える
 */
const SCRIPT = `
self.MonacoEnvironment = {
  globalAPI: false,
  getWorkerUrl: (_id, label) =>
    "${ASSETS}/" + (label === "json" || label === "graphql" ? label : "editor") + ".worker.js",
};
const fetcher = async ({ query, variables, operationName }, { headers } = {}) => {
  const response =
    operationName === "IntrospectionQuery"
      ? await fetch("${API_INTROSPECTION_PATH}")
      : await fetch("${API_GRAPHQL_PATH}", {
          method: "POST",
          credentials: "omit",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ query, variables, operationName }),
        });
  return response.json();
};
YogaGraphiQL.renderYogaGraphiQL(document.getElementById("root"), {
  fetcher,
  title: "CANSHI API",
  logo: '<img src="/icon.svg" alt="" width="32" height="32">',
  headers: JSON.stringify({ Authorization: "Bearer canshi_xxxx" }, null, 2),
  defaultQuery: ${JSON.stringify(DEFAULT_QUERY)},
  shouldPersistHeaders: false,
});
`;

/**
 * API をブラウザで試す画面（GraphiQL）。CANSHI と同じオリジンで動くため、読み込めるものを自分のサイトに限り、
 * ほかのサイトに埋め込めないようにする
 */
export function graphiqlPage(): Response {
  const nonce = crypto.randomUUID();
  const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GraphiQL | CANSHI API</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${ASSETS}/graphiql.css">
<style nonce="${nonce}">body { margin: 0 } #root { height: 100dvh }</style>
</head>
<body>
<div id="root">読み込んでいます</div>
<script src="${ASSETS}/yoga-graphiql.umd.js"></script>
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>
`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}'`,
        // エディターが、要素の style と <style> を書き換えて色を付ける
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "font-src 'self' data:",
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'none'",
      ].join("; "),
    },
  });
}
