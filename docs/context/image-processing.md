# 画像処理（`packages/image`）

#933 の段階 4。使い方・上限・開発のしかたは [`packages/image/README.md`](../../packages/image/README.md) にある。

## 決めたこと

- **決定** 画像処理だけを Go のコンテナで行い、バックエンド全体は TypeScript のままにする（#933）
- コンテナは D1・R2 に触らず、画像を受け取って返すだけにする。プレビューから本番の `canshi-image` を呼んでも、データが混ざらない
- EXIF の向きは、コンテナではなくメインアプリが読んで渡す。写真を保存するときにメタデータを消しながら読んでおり、同じ処理を
  2 つの言語で持たないため
- `canshi-image` の URL は作らず、Service Binding だけで呼ぶ。コンテナはいつも 1 つで、1 枚ずつ処理する。大きい画像は 1 枚で
  1GiB 近くを使い、並べて処理できないため。混んだら早く断り、呼び出し側でやり直す
- コンテナの方式は `durable_object`（以前の `default` は非推奨で、後から変えられない）。イメージの入れ替えと停止を
  Durable Object のコードで行う
- サムネイルは、写真を保存して応答した後に作る（#972）。コンテナの起動（数秒）を利用者に待たせず、コンテナが止まっていても写真を
  失わないため。Cloudflare Queues は使わず、`media_assets` の列と、すでにある 15 分ごとの定期実行でやり直す
- サムネイルができるまでは、同じ URL で元の画像を返す（`private, no-cache`）。GraphQL の `thumbnailUrl` も、できたかどうかで
  変えない。画面が、できたことを知って読み直す仕組みを持たずに済む
- ブラウザでの縮小と photon は残さない（#974）。コンテナが応答しないときは元の画像を表示するため、代わりのサムネイルは要らない。
  動画の 1 場面の切り出しだけは、サーバーで動画を読めないため、ブラウザに残す
- 共通のごはん商品の画像（AI・API から登録するもの）は、応答の前に加工する（#973）。正方形の JPEG だけを保存する決まりで、元の画像を
  代わりに出せないため。コンテナが使えないときは、商品も保存せずに断り、やり直してもらう
- **要確認** 5,000 万画素を超える画像や、デコードできない画像も、ヘッダーが読めれば受け付け、元の画像を表示する（#972）。
  応答した後にしかわからず、写真を失わせないため
- **要確認** 最後の画像から 2 分で止める（#970）。続けて写真を選ぶときに起動を待たずに済み、使っていない時間の費用も小さい長さ
- **要確認** 画素数の上限は 5,000 万（#971）。4,800 万画素のスマートフォンの写真を通し、`basic`（1GiB）に収まる値にした

## 本番で測った結果（2026-12-27、#969）

写真に似せて作った画像で測った。スマートフォンで撮った写真ではまだ測っていない。

- デプロイした直後の 1 枚目は、起動を含めて約 6 秒。数分止まった後の 1 枚目は約 0.7 秒。何時間も使わなかった後の時間はわからない
- 動いているときは、1,200 万画素が約 0.5 秒、4,800 万画素が約 0.9 秒。`--cpus=0.25` にした手元のコンテナより速い
- 最後の画像から 2 分半後には、コンテナが止まっていた

## ハマりどころ

- Durable Object の `ctx.container.monitor()` を待ったままにすると、最長 15 分休めず、コンテナも止まらない。起動の失敗は
  `running` で見分け、`monitor()` は入れ替えのときだけ使う
- `ctx.container.start()` は、大きさを省くと `lite`（256MiB）になる。`basic` を必ず書く
- `ctx.container.inspect()` のイメージは、起動の途中は空の文字列になる。版が違うとみなさない
- `wrangler deploy`・`wrangler dev` は `docker build --load` を使うため、buildx がないと `unknown flag: --load` で失敗する
- コンテナのサーバーから、本文のない応答（204 など）を返さない。workerd は `getTcpPort()` の接続を使い回し、本文のない応答の次の
  リクエストを `Container port connection closed unexpectedly` で切る
  （[cloudflare/workerd#7597](https://github.com/cloudflare/workerd/issues/7597)）。起動の確認の `/healthz` が 204 を返していたため、
  その次の画像が必ず失敗していた。報告の多くは `wrangler dev` で、本番では、応答が Durable Object の次のイベントまで
  返ってこないことがあるという報告が同じ issue にある。2026-12-27 に本番で 20 回送った範囲では、時間切れ（504）は起きなかった
- `getTcpPort()` の `fetch()` に、受け取った `Request` をそのまま渡さない。コンテナには http の URL でしかつなげないため、URL を
  作り直して本文だけを渡す
- メンテナーの PC（Arch Linux）の `wrangler dev` では、補助のコンテナだけが動いて本体が作られず、`operation timed out` になる。
  ufw が Docker からホストへの接続を止めているが、ufw のない使い捨ての Docker の中でも同じだったため、原因はほかにもある。
  通しの動きは CI（`image.yml` の `worker`）で確かめる
- `gen2brain/webp` は `-tags nodynamic` を付けないと動的リンクになり、distroless の static のイメージで起動しない
- `gen2brain/webp` の `Decode` は、WebP の YCbCr（16〜235 の範囲）を、0〜255 が前提の `image.YCbCr` にそのまま入れて返す。
  直さないと、WebP の写真だけ白っぽくなる（`decode.go` の `expandRange`）
- `x/image/draw` の `CatmullRom` は、元の画素の数だけ時間とメモリを使う。大きい JPEG では先に整数分の 1 に縮める
  （`shrink.go`）。4,800 万画素で 9 秒が 3 秒になった
- 標準の `image/jpeg` は、プログレッシブ JPEG の係数を 1 画素に 12 バイトで持つ。上限を決めるのは、ふつうの写真ではなくこの形
- `image/gif` の `DecodeAll` や WebP の `DecodeAll` は、コマの数だけメモリを使う。1 枚目だけを読む `Decode` を使う
- 新しいパッケージを足す PR と、`catalog` の版を上げる Renovate の PR が別々にマージされると、Git では衝突しないまま、
  `pnpm-lock.yaml` の新しいパッケージだけが古い版を指して残る。`pnpm install --frozen-lockfile` が失敗し、`main` の CI と、
  すべての Worker の自動デプロイが止まる（#1057 で起きて #1066 で直した）。パッケージを足す PR は、マージの直前に `main` を
  取り込んで CI を通す。直すときは `pnpm install --fix-lockfile --lockfile-only`（`--fix-lockfile` がないと失敗する）
