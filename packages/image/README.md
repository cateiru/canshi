# canshi-image

写真のサムネイルなどを作る、画像処理の Worker（Worker 名 `canshi-image`）。Go のコンテナで処理する。
画像を受け取り、小さくした画像と寸法を返すだけで、D1・R2 には触らない。

メインアプリの Worker はメモリが 128MB までで、400 万画素を超える画像を読めなかった。コンテナなら、4,800 万画素の
スマートフォンの写真もそのまま処理できる（#933 の段階 4）。

## Worker と Durable Object（`src/`）

Service Binding だけで呼び、URL は持たない。受け取った画像を、いつも同じ名前の Durable Object（`ImageContainer`）に渡し、
Durable Object がコンテナを 1 つだけ動かす。

| 状況 | 動き |
| --- | --- |
| コンテナが止まっている | 起動して、`/healthz` が通るまで待ってから渡す（15 秒まで） |
| ほかの画像を処理している | 1 枚ずつ順に処理する。8 枚・15 秒まで待たせ、超えたら 503（`busy`） |
| デプロイで新しいイメージになった | 次の画像を渡す前に、古いコンテナを終わらせて（10 秒待っても終わらなければ止めて）入れ替える。処理中の画像がある間は入れ替えない |
| 処理が 35 秒で終わらない | コンテナごと止めて 504（`timeout`） |
| コンテナが落ちた | 502（`container_failed`）。次の画像で起動し直す |
| 起動しない | 503（`container_unavailable`） |
| 使わない | 最後の画像から 2 分ほどで止まる。止まっている間は費用がかからない |

エラーの本文と、ステータスの意味は、下の「エラー」と同じ。ほかに、操作がないときは 404（`not_found`）を返す。
失敗の理由は Workers Logs（`canshi-image`）に残り、種類とステータスだけを Mackerel にも送る（`src/logError.ts`。
[`docs/deploy.md`](../../docs/deploy.md) の「画像処理のエラーのログ」）。

**処理が終わった後に `monitor()` を待ったままにしない。** Durable Object が最長 15 分休めず、その間コンテナも止まらないため、
使っていない時間の費用がかかる。`monitor()` は、入れ替えで古いコンテナが終わるのを待つときだけ使う。

### 開発

```sh
pnpm --filter @canshi/image typecheck
pnpm --filter @canshi/image test
pnpm --filter @canshi/image cf-typegen   # wrangler.jsonc を変えたとき
```

### 通しのテスト

`wrangler dev` で動かした Worker に画像を送り、起動・処理・落ちたときの起動し直し・自動の停止を確かめる
（CI の `Image` でも動く）。Docker（buildx を含む）が要る。最後の自動の停止まで、3 分ほどかかる。

```sh
pnpm --filter @canshi/image dev
IMAGE_WORKER_URL=http://localhost:8787 pnpm --filter @canshi/image test src/worker.smoke.test.ts
```

環境によっては、`wrangler dev` の補助のコンテナ（名前が `-proxy` で終わるもの）だけが動いて本体が作られず、503 のまま
進まない（Arch Linux の PC で起きた。原因はわかっていない）。そのときは CI で確かめる。

### 本番で測る

`canshi-image` は URL を持たないため、手元で動かす Worker から、Service Binding で本番の `canshi-image` を呼ぶ
（`scripts/measure/`。デプロイはしない）。`wrangler login` が要る。

```sh
pnpm --filter @canshi/image measure:proxy
# 別の端末で。送った写真はどこにも保存されない
pnpm --filter @canshi/image measure --times 5 ~/photo.jpg
pnpm --filter @canshi/image measure --op jpeg ~/photo.heic
```

1 行目は、コンテナが止まっていれば起動の時間を含む。「内訳」は、コンテナの中で段階ごとにかかった時間（ミリ秒）。

### デプロイ

[`docs/deploy.md`](../../docs/deploy.md) の「画像処理（canshi-image）」を参照。

## コンテナ（`container/`）

Go の HTTP サーバー。`GET /healthz` は準備ができていれば 200 を返す（本文を空にしない。
理由は `docs/context/image-processing.md` の「ハマりどころ」）。

| 操作 | 返すもの |
| --- | --- |
| `POST /thumbnail?orientation=<1〜8>` | 長辺 512px 以下の WebP（品質 80） |
| `POST /square?orientation=<1〜8>` | 中央を正方形に切り抜いた、一辺 800px 以下の JPEG（品質 85）。透明な部分は白にする |
| `POST /jpeg` | HEIC を、大きさを変えずに変換した JPEG（品質 90）。透明な部分は白にする。HEIC 以外は 415 |

- 本文に画像（JPEG・PNG・WebP・GIF・HEIC）をそのまま入れる。動く画像は 1 枚目を使う。小さい画像は拡大しない
- `orientation` は EXIF の Orientation。画像の中の EXIF は読まない。メインアプリが写真を保存するときに読んでいて
  （`src/features/media/domain/exif.ts`）、同じ処理を 2 つの言語で持たないため。省略すると 1（そのままの向き）
- HEIC は、ファイルが持つ向き（`irot`・`imir`）をコンテナで直すため、`orientation` を渡さない。`/jpeg` の結果には、撮影した場所などの
  情報は残らず、色の決まり（ICC プロファイル）だけを引き継ぐ
- 応答の `X-Image-Width`・`X-Image-Height` に、返した画像の寸法を入れる。`Server-Timing` に、段階ごとにかかった時間を入れる

### エラー

本文は `{"error":{"code":"…"}}`。呼び出し側は、ステータスでやり直すかを決める。

| ステータス | `code` | 意味 |
| --- | --- | --- |
| 400 | `bad_request` | `orientation` の値がおかしい |
| 413 | `too_large` | ファイルが 20MiB を超えている |
| 415 | `unsupported_format` | 対応していない形式 |
| 422 | `too_many_pixels`・`invalid_image` | 画素数か辺の長さの上限を超えている・壊れている |
| 500 | `failed` | 処理に失敗した・本文が途中で切れた |
| 502 | `container_failed` | コンテナが途中で落ちた（Durable Object が返す） |
| 503 | `busy`・`container_unavailable` | ほかの画像を処理している・コンテナが起動しない（Durable Object が返す） |
| 504 | `timeout` | 30 秒で終わらなかった |

4xx は、同じ画像を何度送っても変わらない。503 は後でやり直せる。

### 上限

小さいファイルでも、展開すると大量のメモリを使わせることができる。画素のメモリを取る前に、ヘッダーの寸法で断る。

- 画素数は 5,000 万まで。4 色（CMYK）の JPEG と、1 色が 8 ビットを超える HEIC は 2,500 万まで。一辺は 65,535px まで（縮小の処理は、辺の長さの分だけ
  中間のメモリを使う）
- 処理は 30 秒まで、同時に 1 枚だけ
- HEIC は、ファイルの大きさの 4 倍までしか読まない。小さいファイルでも、同じ部分を何度も指すと際限なく読ませることができるため
- いちばんメモリを使うのは、色を間引かないプログレッシブ JPEG。上限いっぱいのものを続けて送って、最大で約 870MiB
  （`basic` は 1GiB）。上限を変えるときは、下の「コンテナのテスト」で落ちないことを確かめる

### 開発

`packages/image/container` で実行する。**`-tags nodynamic` を必ず付ける。** 付けないと、WebP のライブラリが libwebp を
探すために動的リンクになり、配布するイメージ（distroless の static）で起動しない。

```sh
go vet -tags nodynamic ./...
go test -tags nodynamic ./...
```

コンテナのテストは、本番と同じメモリに絞ったコンテナに、上限いっぱいの画像と壊れた画像を送る（CI の `Image` でも動く）。

```sh
docker build -t canshi-image .
docker run --rm -d --name canshi-image --memory=1g --memory-swap=1g -p 127.0.0.1:18080:8080 canshi-image
IMAGE_SERVER_URL=http://127.0.0.1:18080 go test -tags nodynamic -count=1 -run TestContainer -v .
docker stop canshi-image
```

`--cpus=0.25` も付けると、`basic` と同じ速さで動く。手元で測った時間（本番の値ではない。写真に似せて作った画像）：

| 画像 | サムネイル | 正方形 |
| --- | --- | --- |
| JPEG 1,200 万画素 | 約 1.6 秒 | 約 2.2 秒 |
| JPEG 4,800 万画素 | 約 2.9 秒 | 約 3.2 秒 |

`/jpeg` は、4,800 万画素の HEIC（8.3MB の写真）で約 19 秒、メモリは最大で約 340MB。縦向きの写真は、向きを直すために約 2 秒
余計にかかる。
