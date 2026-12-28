# @canshi/email

お知らせのメール（[`src/features/email-notifications`](../../src/features/email-notifications)）の HTML の
テンプレート。[React Email](https://react.email/) のコンポーネントで書き、メインアプリの Worker の中
（通知の定期実行の Workflow）で HTML にする。

## 置くもの・置かないもの

- 置く：メールのテンプレート（React Email のコンポーネント）と、HTML にする関数
- 置かない：メールに載せる中身を決める規則（件名・並べるお知らせ・URL の作り方）と、テキストの本文。
  これらはメインアプリの `src/features/email-notifications/domain/emailMessage.ts` に置き、テンプレートには
  props で渡す。React Router・Hono・DB・アプリの実装（`@/*`）にも依存しない（Biome の `noRestrictedImports`、
  `biome.json` の `packages/email/**` の overrides で禁止している）

ビルドの手順は持たず、ソースを `package.json` の `exports` で公開する。使う側（Worker をバンドルする wrangler・
Vitest・Playwright）がそれぞれバンドルする。

| export | 内容 |
| --- | --- |
| `renderNotificationEmail(props)` | お知らせを 1 通にまとめたメール（`src/templates/NotificationEmail.tsx`） |
| `renderTestEmail(props)` | 通知設定から予約するテストメール（`src/templates/TestEmail.tsx`） |

どちらも、ロゴ・本文のカード・配信停止の案内を並べる共通の枠（`src/components/EmailLayout.tsx`）を使う。

## 書くときに気をつけること

- **テキストの本文と同じ内容にする。** HTML を表示しないメールアプリのため、テキストの本文も一緒に送っている
  （multipart/alternative）。文言を変えたときは `emailMessage.ts` のテキストもそろえる
- **色・余白はスタイルの値を直接書く。** メールアプリは CSS カスタムプロパティ・`color-mix()`・`<style>` の
  クラスを解釈しないものが多いため、`style` で書く（React Email のコンポーネントがメール向けの HTML にする）。
  色はアプリのデザイントークン（`packages/shared/src/styles/tokens.css`）のライトテーマの値を計算して
  `src/theme.ts` に持つ
- **画像は PNG を、アプリのオリジンから読み込む。** Gmail などは SVG を表示しない。ロゴは
  `public/icons/icon-192.png` を使う。開いたかどうかを知る手がかりにならないよう、ユーザーごとに URL を変えない
- **React Email の `render` は使わない。** 整形のための Prettier などを読み込み、Worker が 300KB ほど大きくなる。
  `src/render.ts` の `renderEmail` で HTML にする
- **利用者が入れた値（ねこの名前など）は、文字として渡す。** React が HTML の特殊文字を変換するため、
  `dangerouslySetInnerHTML` は使わない

## VRT

テンプレートから作った HTML を Playwright でページに読み込んで撮り、reg-suit で前のコミットと比べる
（ビジュアルリグレッションテスト）。テストはリポジトリルートの `e2e/email/`、設定は
`e2e/configs/playwright.email-vrt.config.ts` と `e2e/configs/regconfig.email.json` にある。

- お知らせが 1 件・複数件のメールと、テストメールを、PC（800px）とスマートフォン（390px）の幅で撮る。
  テンプレートや見た目の出し分けを足したら、ここにも足す
- サーバーは起動しない。ロゴの画像は、リクエストを横取りして `public/icons` の画像を返す

VRT のワークフロー（`.github/workflows/vrt.yml`）の `vrt-email` ジョブは、main への push では毎回、PR では
このパッケージ・VRT の設定・ロゴの画像・依存関係を変えたときに実行する。結果は `canshi/vrt-email/<コミット>/` に
置き、PR にコメントする。

ローカルではリポジトリルートで次のように実行する。撮った画像は `vrt-screenshots/email/actual/` に書き出す。
テンプレートを変えたときの見た目の確認にも使える。

```bash
pnpm vrt:email
```

## 開発コマンド

リポジトリルートから `pnpm --filter @canshi/email <script>` で実行するか、このディレクトリで直接実行する。

```bash
pnpm typecheck   # tsc --noEmit
pnpm test        # vitest run（HTML に載せる内容の単体テスト）
```

実際に送られるメールは、ローカルの `wrangler dev` で通知の定期実行を動かすと、送らずに内容がログとファイルに
出る（[`docs/deploy.md`](../../docs/deploy.md) の「お知らせのメール」節）。
