# @canshi/log-forwarder

ほかの Worker のログを [Mackerel](https://mackerel.io/) のログに送る
[Tail Worker](https://developers.cloudflare.com/workers/observability/logs/tail-workers/)
（Worker 名 `canshi-log-forwarder`）。管理画面の操作の記録（監査ログ）などを、D1 に書かずに残すために使う。

送る元の Worker の wrangler の設定に `tail_consumers` でこの Worker を指定すると、その Worker が実行される
たびに実行の記録（`TraceItem`）を受け取り、OpenTelemetry のログ（OTLP/HTTP の JSON）にして
Mackerel に送る（`src/mackerel.ts`）。HTTP のリクエストは受けない。

## 送るもの

1 回の実行から、次のものをログにする（`src/otlp.ts`）。ログも例外もない正常な実行（アクセスログ）は送らない。

- console の出力。重要度は `console.debug` が DEBUG、`console.log`・`console.info` が INFO、`console.warn` が
  WARN、`console.error` が ERROR。本文は引数を文字列にして空白でつないだもの（文字列はそのまま、ほかの値は
  JSON、Error はスタック）
- 捕まえられなかった例外（ERROR）
- 例外がないのに異常な結果（CPU 時間の超過など。ブラウザが接続を切っただけのものは除く）で終わった実行（ERROR）

それぞれのログには、リクエストの方法（`http.request.method`）・パス（`url.path`。クエリは送らない）・
応答のステータス（`http.response.status_code`）・Ray ID（`cloudflare.ray_id`）・実行の結果
（`cloudflare.outcome`）を属性として付ける。ヘッダー（Cookie・Access の JWT など）は送らない。

Mackerel では、`service.namespace` が `canshi`、`service.name` が送る元の Worker 名（`canshi-admin` など）の
サービスとして表示される。Worker Previews のプレビューから送ったログは `deployment.environment.name` が
`preview` になる。

`console.info(JSON.stringify({ ... }))` のように JSON の文字列を 1 つだけ渡すと、ログの本文がそのまま JSON になり、
Mackerel のログの検索画面でキーと値で絞り込める（構造化ログ）。OTLP の属性では絞り込めない。

Mackerel に送れなかったとき（API キーの未設定・Mackerel のエラー・通信の失敗）は、送り直さずにこの Worker
自身の Workers Logs にエラーを残す。この Worker の失敗は、送る元の Worker の応答には影響しない。

## 設定

| 名前 | 種類 | 内容 |
| --- | --- | --- |
| `MACKEREL_API_KEY` | シークレット | Mackerel の API キー。**Write 権限**のものを使う。未設定なら送らない |

Mackerel のログの Free プランは月 1GB まで送れ、30 日保存される。送る量は、送る元の Worker の console の出力の
量で決まる。

## 送る元の Worker につなぐ

送る元の Worker の wrangler の設定に次を書く。**この Worker を先にデプロイしておく**（まだない Worker を
`tail_consumers` に書くと、送る元のデプロイが失敗する）。

```jsonc
"tail_consumers": [{ "service": "canshi-log-forwarder" }]
```

`tail_consumers` は Worker Previews の設定（`previews`）には引き継がれない。プレビューのログも送るときは
`previews` にも書く。Tail Workers は Workers の Paid プランで使え、この Worker の CPU 時間で課金される。

## 開発コマンド

リポジトリルートから `pnpm --filter @canshi/log-forwarder <script>` で実行する。

```bash
pnpm typecheck   # tsc --noEmit
pnpm test        # vitest run
pnpm cf-typegen  # wrangler.jsonc から worker-configuration.d.ts を再生成
pnpm run deploy  # wrangler deploy（run を省くと pnpm 組み込みの pnpm deploy になる）
```

デプロイの手順は [`docs/deploy.md`](../../docs/deploy.md) の「ログの転送（Mackerel）」節を参照。
