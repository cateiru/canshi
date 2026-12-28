# 手元の環境でのハマりどころ

起動の手順は [`README.md`](../../README.md) と [`docs/plans/02_local_dev_docker.md`](../plans/02_local_dev_docker.md) にある。
ここには、動かなくなったときの原因と直し方を書く。

## Docker の dev サーバーと依存

`docker-compose.yml` の `app` は、`node_modules` をホストとは別のボリュームに持つ。コンテナは root で動く。

- **パッケージを足した・更新したあとに `Module not found` になる**：コンテナの中でも入れ直す
  （`docker compose exec app pnpm install --frozen-lockfile`）。動いている dev サーバーが古い依存を読んだまま 500 を返すときは、
  コンテナを再起動する
- **ホストの `pnpm` が権限のエラーで止まる**：コンテナの `pnpm install` が、ホストと共有している `packages/*/node_modules` に
  root の持ち物を作るため。`pnpm` はスクリプトを実行する前に依存を確かめて入れ直すので、途中で止まると `node_modules/.bin` の中身が
  消えることもある。コンテナで所有者を戻してから、ホストで `pnpm install --frozen-lockfile` を実行すると直る
- 検査だけなら `node_modules/.bin/vitest`・`tsc`・`biome` を直接呼ぶと、入れ直しが走らない
- **直したあとも `tsc` が大量のエラーを出す**：壊れていたときの `tsconfig.tsbuildinfo` が残っている。
  `node_modules/.bin/tsc --noEmit --incremental false` で通るなら、`tsconfig.tsbuildinfo` を消して作り直す
- **workerd が「No CA certificates were loaded from the system」で起動せず、全ページが 500 になる**：コンテナのイメージに
  `ca-certificates` が入っていない。コンテナの中で入れて再起動する（イメージを作り直すとまた起きる）
- **React Router に替える前（#1037 より前）のブランチと行き来する**：使うパッケージが違うため、ホストでもコンテナでも、移るたびに
  `pnpm install --frozen-lockfile` で入れ直す。残っている `.next`・`.open-next` は消してよい
- `pnpm build` は `build/` を作り直す。`wrangler dev` を動かしたままビルドすると、配信するファイルがなくなって止まるため、起動し直す
- コンテナが作った `test-results/`・`playwright-report/`・`vrt-screenshots/` には、ホストから書き込めない。Playwright の
  `--output` で出力先を変える。VRT の画像は、実行したディレクトリの `vrt-screenshots/` に出る

## ローカルの D1・R2

- dev サーバーは `.wrangler/state` の D1 を使う。ほかのディレクトリから `wrangler d1` を使うときは、`--persist-to` で同じ場所を指す
- dev サーバーが動いているあいだに `wrangler d1 execute` を実行すると、まれに `SQLITE_BUSY` で失敗する。少し待ってやり直す
  （`e2e/app/helpers.ts` の `executeSql` は自動でやり直す）
- R2 の中身もコンテナの root の持ち物になる。ホストで起動した管理画面から書き込めないときは、確認用の画像をコンテナの中の
  `wrangler r2 object put … --local` で置く
- E2E を途中で止めると、作った猫が残る。猫が 100 匹を超えると `/cats`・`/notifications` の表示に数秒かかり、既定の 5 秒待ちの
  確認が失敗する。`expect` の `timeout` を延ばして流し直す
- シードを変えたときは、足した行だけを流す。`vrt-seed.sql` をもう一度すべて流すと、主キーの重複で失敗する
- 症状の確認・誕生日などの通知は、日本時間の 18:00 以降でないと作られない

## 開発サーバーでは確かめられないもの

開発サーバーは、画面を Vite が、API などを `src/server/app.ts` が返し、`src/worker.ts` を通らない（`scripts/viteServerApp.mts`）。
`/mcp`・同意画面・IP ごとのレート制限・定期実行・Workflow と、画面の配信（リダイレクト・キャッシュ・404）は、`pnpm cf:preview` で確かめる
（[`docs/deploy.md`](../deploy.md) の「画面の配信」「MCP サーバー」）。ビルドで変わる動きもあり、関数を `toString()` で埋め込んだスクリプトが
本番だけで失敗した例がある（#1008）。
