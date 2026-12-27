# ヘルプ

アプリの使い方を説明するヘルプ（`/help/*`）。ログインしていなくても見られる
（`src/features/auth/domain/publicPaths.ts`）。業務の規則を持たないため、層に分けずに置く。

ヘルプは、利用規約・プライバシーポリシーとともに、検索エンジン・AI のクローラーに読ませる
（`public/robots.txt`。ほかのページは読ませない）。`public/sitemap.xml` には `topics.ts` の記事をすべて載せる。
記事を追加したら `pnpm sitemap:generate` で書き出す（忘れると `sitemap.test.ts` が落ちる）。

## 構成

- `constants.ts`: ヘルプの一覧（`/help`）の URL。どのページにもあるフッター（`src/components/ui/links.tsx` の `Footer`）からも移動できる
- `topics.ts`: ヘルプの記事の一覧（`/help` の並び・見出し・アイコンと、sitemap.xml に載せるページ）。記事を追加したらここにも追加する
- `recordHelps.ts`: 記録の種類ごとの記事（`/help/records/<記録の種類>`）の中身
- `HelpArticle.tsx`: 記事の共通の枠（パンくず・見出し・関連するヘルプ）
- `HelpSteps.tsx`・`HelpScreenshot.tsx`: 手順と、スマートフォンの画面のスクリーンショット
- `HelpShortcuts.tsx`・`shortcuts.ts`: 手順に添える、ログイン中のユーザーの家・ねこの画面への導線
  （`HelpSteps` の `action` に渡す）。ブラウザから GraphQL で読み、ログインしていないときや、開く先の家・ねこがないときは出さない
- 記事のページは `src/app/help/<slug>/page.tsx` に置く
- ヘルプの一覧（`/help`）には、はじめてガイド（`src/features/tour`）をはじめるカードを、ログイン中だけ出す

## スクリーンショット

`public/images/help/<name>.webp` に置き、名前は `screenshots.ts` の `HELP_SCREENSHOT_NAMES` で管理する。
LP（`packages/lp`）も、画面の例としていくつかを取り込んでいる（`household-invitation`・`record-feeding`）。
名前を変える・消すときは LP の import も直し
（`pnpm --filter @canshi/lp typecheck` で見つかる）、撮り直したときは LP の見た目も確かめる。
画面を変えたときは、次のコマンドで撮り直せる（ローカルの D1 に、撮影用のユーザー・家・ねこを作る）。

```sh
pnpm db:migrate:local  # 初回のみ
pnpm help:screenshots
```

`pnpm help:screenshots` は `pnpm dev` を起動して `e2e/app/help-screenshots.capture.ts` を実行する。
撮影する環境のフォントによらず同じ見た目になるよう、撮影時は Google Fonts から Noto Sans JP を読み込んで
日本語のフォントをそろえる（インターネットに接続できる環境で実行すること）。
起動済みの dev サーバーを使う場合は、通知設定の画面を撮れるよう
`NEXT_PUBLIC_VAPID_PUBLIC_KEY=help-screenshots pnpm dev` で起動しておくこと
（`e2e/configs/playwright.help-screenshots.config.ts` 参照）。
