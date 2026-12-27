# @canshi/log-forwarder

ほかの Worker のログを [Mackerel](https://mackerel.io/) のログに送る
[Tail Worker](https://developers.cloudflare.com/workers/observability/logs/tail-workers/)
（Worker 名 `canshi-log-forwarder`）。管理画面の操作の記録（監査ログ）と、メインアプリ・画像処理（`canshi-image`）の
エラーのログを、D1 に書かずに残すために使う。

送る元の Worker の wrangler の設定に `tail_consumers` でこの Worker を指定すると、その Worker が実行される
たびに実行の記録（`TraceItem`）を受け取り、送るものだけを OpenTelemetry のログ（OTLP/HTTP の JSON）にして
Mackerel に送る（`src/mackerel.ts`）。HTTP のリクエストは受けない。

## 送るもの

console の出力を丸ごとは送らない。Hono が捕まえた例外の `console.error` や D1 のエラー（SQL のパラメーターを
含みうる）には、お問い合わせの本文などの利用者のデータが混ざりうるため。送るのは次の 2 つだけ（`src/otlp.ts`）。

- **構造化イベント**：送る元の Worker が、`event`（文字列）を持つオブジェクトを 1 つだけ console に渡したもの。
  `console.info({ event: "admin.audit", ... })` のように書く（JSON の文字列を 1 つ渡してもよい）。本文はその
  オブジェクトの JSON。重要度は `console.debug` が DEBUG、`console.log`・`console.info` が INFO、
  `console.warn` が WARN、`console.error` が ERROR。送る元が、外に出してよい項目だけで作ったオブジェクトに
  `event` を付けて送るものを決める。今あるのは次の 4 つ
  - `admin.audit`：管理画面の書き込みの操作（`packages/admin/src/audit/auditLog.ts`）
  - `app.error`：メインアプリで捕まえたエラー（`src/features/shared/logError.ts`）
  - `app.request_error`：メインアプリで Next.js が捕まえた例外（`src/instrumentation.ts`）
  - `image.error`：画像処理のエラー（`packages/image/src/logError.ts`）
- **失敗の要約**：捕まえられなかった例外・異常な結果（CPU 時間の超過など。ブラウザが接続を切っただけのものは
  除く）・5xx の応答のどれかで終わった実行を、本文「Worker の実行が失敗しました」の ERROR のログ 1 件にしたもの。
  例外は名前（`exception.type`）だけを送り、メッセージ・スタックは送らない。詳細は Workers Logs で、
  `cloudflare.ray_id` などから探す。Workflow のステップが失敗してインスタンスが終わっても、実行は成功として
  届き（例外も付かない）、要約にならない。Workflow の失敗は、Workflow の中で捕まえて構造化イベントを出す
  （`src/workflows/notification.ts`）

どちらのログにも、リクエストの方法（`http.request.method`）・パス（`url.path`）・応答のステータス
（`http.response.status_code`）・Ray ID（`cloudflare.ray_id`）・実行の結果（`cloudflare.outcome`）を属性として付ける。
ヘッダー（Cookie・Access の JWT など）と URL のクエリは送らない。パスのうち ID・トークンのような部分（16 文字以上で、
大文字か数字を含む区切り）は `REDACTED` に置き換える。カレンダーの購読 URL や招待 URL は、パスのトークンだけで
認証するため。ログが Tail Worker の受け取れる量（1 回の実行で 256KB）を超えて切り詰められたときは
`cloudflare.truncated` を付ける。

Mackerel では、`service.namespace` が `canshi`、`service.name` が送る元の Worker 名（`canshi-admin` など）の
サービスとして表示される。Worker Previews のプレビューから送ったログは `deployment.environment.name` が
`preview` になる。本文が JSON のログ（構造化ログ）なので、Mackerel のログの検索画面で `event` などのキーと値で
絞り込める（OTLP の属性では絞り込めない）。検索画面のレベルの絞り込みは既定で ERROR・WARN だけなので、
INFO のイベントを探すときは INFO も選ぶ。

## 送れなかったとき

通信の失敗（5 秒の時間切れを含む）と、送り直しを求める応答（429・502・503・504）のときだけ、少し待って
3 回まで送る。それでも送れなかったとき・API キーの未設定・ほかのエラー（キーの誤りなど）・一部のログを
受け付けなかった応答は、この Worker 自身の Workers Logs にエラー・警告を残す（`Mackerel にログを送れませんでした`
など）。この Worker の失敗は、送る元の Worker の応答には影響しない。

次のときは、送る元の Worker の操作が Mackerel に残らないことがある。漏れなく残すことは保証しない。

- Mackerel や Cloudflare の障害で、3 回とも送れなかったとき
- 送る元の Worker の実行がログの量の上限を超え、切り詰められたとき
- 送る元の Worker の処理が終わったあとに、Tail Worker が動けなかったとき

## 設定

| 名前 | 種類 | 内容 |
| --- | --- | --- |
| `MACKEREL_API_KEY` | シークレット | Mackerel の API キー。**Write 権限**のものを使う。未設定なら送らない |

Mackerel のログの Free プランは月 1GB まで送れ、30 日保存される。

## 送る元の Worker につなぐ

送る元の Worker の wrangler の設定に次を書く。**この Worker を先にデプロイしておく**（まだない Worker を
`tail_consumers` に書くと、送る元のデプロイが失敗する）。

```jsonc
"tail_consumers": [{ "service": "canshi-log-forwarder" }]
```

`tail_consumers` は Worker Previews の設定（`previews`）には引き継がれない。プレビューのログも送るときは
`previews` にも書く。Tail Workers は Workers の Paid プランで使え、送る元の Worker の実行のたびに動き、
この Worker の CPU 時間で課金される。

## 開発コマンド

リポジトリルートから `pnpm --filter @canshi/log-forwarder <script>` で実行する。

```bash
pnpm typecheck   # tsc --noEmit
pnpm test        # vitest run
pnpm cf-typegen  # wrangler.jsonc から worker-configuration.d.ts を再生成
pnpm run deploy  # wrangler deploy（run を省くと pnpm 組み込みの pnpm deploy になる）
```

デプロイの手順は [`docs/deploy.md`](../../docs/deploy.md) の「ログの転送（Mackerel）」節を参照。
