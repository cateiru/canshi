# @canshi/lp

CANSHI の紹介ページ（LP）。メインアプリ（`canshi`）・管理画面（`canshi-admin`）とは別の
Cloudflare Workers（Worker 名 `canshi-lp`）として配信する。公開するホスト名は `about.canshi.app`
（`src/site.ts` の `SITE_URL` と `wrangler.jsonc` の `routes`。`src/site.test.ts` で揃っていることを確かめる）。

## 構成

[Astro](https://astro.build/) の静的出力（SSG）で、ページを HTML に書き出して配信する。検索エンジンが
JavaScript を実行しなくても中身を読めるようにし、表示も速くするため。

- ページの中身は React のコンポーネント（`src/components/*.tsx`・CSS Modules）で書き、`@canshi/shared` の
  tokens.css・UI 部品（`ButtonLink` など）・記録のアイコンをそのまま使う。Astro の `client:*` の
  ディレクティブを付けず、ビルド時に HTML にするだけにして、**アクセス解析のビーコンのほかに JavaScript を
  読み込まない**（`src/build.test.ts` で確かめる）。動きが必要になっても、まず CSS で済ませる
- `.astro` は、`<head>` を持つレイアウト（`src/layouts/BaseLayout.astro`）と、ページ（`src/pages/*.astro`）の
  薄い入れ物だけにする。Biome は `.astro` の先頭のスクリプト（frontmatter）しか見ず、テンプレートの中で使う
  import・変数を「使っていない」と誤って判定するため、`biome.json` の overrides で `.astro` だけ
  `noUnusedImports`・`noUnusedVariables` を外している
  （[Biome の対応状況](https://biomejs.dev/internals/language-support/#html-super-languages-support)）
- OG 画像（`src/app/opengraph-image.png`）・アイコン（`public/icons/`）・画面の例の一部（ヘルプのスクリーンショット
  `public/images/help/*.webp`）は、メインアプリのファイルを Vite で取り込み、ハッシュ付きの名前で
  `dist/_astro/` に書き出す（二重に持たない）。ヘルプのスクリーンショットを撮り直すと LP の画面の例も変わる
- ほかの画面の例（ヒーローのカレンダー・体重のグラフ・通知）は、実際に使っている端末のスクリーンショットで、
  `src/assets/screenshots/` に置く。上端のステータスバー（時刻・電池など）を切り取り、幅 780px の WebP にして、
  Exif などのメタデータは残さない
- 画面の例は `PhoneScreenshot` で、幅・高さと代替テキストを付けて出す。アプリの画面は端末の枠に入れ
  （`frame="phone"`）、通知のようにアプリの画面でないものは枠を付けずに角丸で見せる（`frame="card"`）。
  最初に見える 1 枚（ヒーロー）だけを先に読み込み（`priority`）、ほかは遅延読み込みにする
- ライトテーマ・標準のコントラスト・標準の文字サイズに固定する（`<html data-theme="light">`）
- アクセス解析に Cloudflare Web Analytics を使う（下の「アクセス解析」）

| パス | 内容 |
| --- | --- |
| `src/site.ts` | LP の公開 URL・アプリの URL などの定数（`site.test.ts` で `wrangler.jsonc` のホスト名と照らす） |
| `src/layouts/BaseLayout.astro` | `<html>`・`<head>`（タイトル・説明・canonical・OG・Twitter のカード・アイコン） |
| `src/pages/index.astro` | トップページ（`/`） |
| `src/pages/404.astro` | 静的アセットにないパスで返すページ（`noindex`）。中身はメインアプリの 404 のページと同じ `ErrorView`（`@canshi/shared/ui`）で描く |
| `src/pages/robots.txt.ts`・`sitemap.xml.ts` | `robots.txt`・`sitemap.xml`（ビルド時に書き出す） |
| `src/seo/structuredData.ts` | JSON-LD（`WebSite`） |
| `src/analytics/beacon.ts` | アクセス解析のビーコンの URL・送り先・設定 |
| `src/components/` | ページの中身（React のコンポーネント。帯ごとに 1 つ。`Section` が帯の見出しと余白を持つ） |
| `public/_headers` | 静的アセットのレスポンスヘッダー（Content-Security-Policy・キャッシュ） |

## SEO

- すべてのページに、タイトル・説明（`meta description`）・OG・Twitter のカードを出す。検索結果に出す
  ページには自己参照の canonical を、404 には `noindex` を出す
- トップページには、検索結果に出すサイト名を伝える JSON-LD の `WebSite` だけを置く。`FAQPage` は Google の
  リッチリザルトが終了しており、`SoftwareApplication` はリッチリザルトに価格と評価が必要なため置かない
- ページを足したら、`src/pages/sitemap.xml.ts` の `PAGE_PATHS` にも足す
- アプリへのリンク（はじめる・ヘルプ・利用規約など）は、`https://canshi.app` の絶対 URL にする（`appUrl()`）

## アクセス解析

Cloudflare Web Analytics のビーコンを、共通のレイアウト（`src/layouts/BaseLayout.astro`）の `</body>` の前に埋め込む。
送る情報と止める方法は、[プライバシーポリシー](https://canshi.app/privacy)の「Cookie・端末のストレージと
アクセス解析」の節に書いている。設定や使うツールを変えるときは、食い違わないかを先に確かめる。

- サイトのトークンは、ビルドのときの環境変数 `WEB_ANALYTICS_TOKEN` で渡す（`astro.config.ts` の `env`）。ないときは
  ビーコンを埋め込まないため、`pnpm dev`・テスト・VRT からは何も送らない。プレビュー（`pnpm run preview`）でも、
  変数を外してからビルドする。サイトとトークンの作り方は [`docs/deploy.md`](../../docs/deploy.md) の「LP」節の
  「アクセス解析」を参照
- ゾーンの自動の差し込みは、メインアプリにも入るため使わない
- `spa: false` を付け、ページを読み込んだときだけ数える。付けないと、ヘッダーのページ内リンク（`#features` など）を
  押すたびに、別のページを見たものとして数えられる
- 読み込めるスクリプトと送り先は `public/_headers` の Content-Security-Policy で決めている。ビーコンの URL を変えるときは
  両方をそろえる（`src/build.test.ts` で確かめる）

## 配信（Workers の静的アセット）

`wrangler.jsonc` は Worker のコード（`main`）を持たず、`dist/` を静的アセットとして配信するだけにする。

- `routes`：`about.canshi.app` のカスタムドメイン。アカウントの Workers 全体の Access（All traffic）は
  カスタムドメインにもかかるため、この Worker の Access を Previews only にして（`infra/access.tf` の
  `lp_preview`）、カスタムドメインを誰でも開けるようにしている
- `html_handling: "auto-trailing-slash"`：`/foo/` で `dist/foo/index.html` を返し、`/index.html` などは
  リダイレクトする
- `not_found_handling: "404-page"`：静的アセットにないパスは `dist/404.html` を 404 で返す
- `public/_headers`（`dist/_headers` に書き出す）：すべてのレスポンスに Content-Security-Policy などを付け、
  ハッシュ付きの `/_astro/*` だけを長くキャッシュする。CSP でアクセス解析のほかのスクリプトとインラインのスタイルを
  禁止するため、`astro.config.ts` で CSS を `<style>` に埋め込まず、画像も data: の URL にしない
- `workers_dev: false`・`preview_urls: true`：workers.dev は作らず、プレビュー・バージョンの URL だけを使う
  （上の Access で CANSHI のアカウントのメンバーだけに見せる）
- `previews: {}`：`wrangler preview`（Worker Previews）は、このブロックがないと失敗する

## 開発コマンド

リポジトリルートから `pnpm --filter @canshi/lp <script>` で実行するか、このディレクトリで直接実行する。

```bash
pnpm dev         # astro dev（http://localhost:4321）
pnpm build       # astro build（dist/ に書き出す）
pnpm typecheck   # astro check（.astro と TypeScript の型チェック）
pnpm test        # vitest run（src/build.test.ts はビルドして HTML・画像の属性を確かめる）
```

`_headers` と 404 の応答を含めて確かめるときは、ビルドしてから `pnpm exec wrangler dev` で配信する。

## VRT

ページを Playwright で撮り、reg-suit で前のコミットと比べる（ビジュアルリグレッションテスト）。テストは
リポジトリルートの `e2e/lp/`、設定は `e2e/configs/playwright.lp-vrt.config.ts` と `e2e/configs/regconfig.lp.json` にある。

- ビルドした `dist/` を `astro preview` で配信して撮る。本番の配信と違い `_headers` の CSP は付かない
- トップページ（よくある質問の答えを開いた状態も）と 404 のページを、PC（1280px）とスマートフォン（390px）の
  幅で撮る。ページや見た目の出し分けを足したら、ここにも足す
- 画面の例は遅延読み込みのため、撮る前にすべての画像を読み込ませる
- フッターは撮るたびに変わるものを出さないため、マスクせずに撮る

VRT のワークフロー（`.github/workflows/vrt.yml`）の `vrt-lp` ジョブは、main への push では毎回（どのコミットにも比較のもとになるスナップショットが
あるように）、PR では LP・共通のパッケージ・LP が取り込むアイコンとヘルプのスクリーンショット・依存関係を
変えたときに実行する。結果は `canshi/vrt-lp/<コミット>/` に置き、PR にコメントする。

ローカルではリポジトリルートで次のように実行する（LP をビルドしてから撮る）。撮った画像は
`vrt-screenshots/lp/actual/` に書き出す。

```bash
pnpm vrt:lp
```

## デプロイ

メインアプリ・管理画面と同じく、Cloudflare 側の GitHub App（Workers Builds）でデプロイする。
初回の設定と公開の手順は [`docs/deploy.md`](../../docs/deploy.md) の「LP」節を参照。

- `pnpm run deploy`：`astro build` のあと `wrangler deploy`（本番）
- `pnpm run preview`：`WEB_ANALYTICS_TOKEN` を外した `astro build` のあと `wrangler preview --ignore-base-config`（Worker Previews）

`run` を省くと pnpm 組み込みの `pnpm deploy` として扱われて失敗するため、必ず付ける。
