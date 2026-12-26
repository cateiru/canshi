# canshi-image

写真のサムネイルなどを作る、画像処理の Worker（Worker 名 `canshi-image`）。Go のコンテナで処理する。
画像を受け取り、小さくした画像と寸法を返すだけで、D1・R2 には触らない。

メインアプリの Worker はメモリが 128MB までで、400 万画素を超える画像を読めなかった。コンテナなら、4,800 万画素の
スマートフォンの写真もそのまま処理できる（#933 の段階 4）。

## コンテナ（`container/`）

Go の HTTP サーバー。`GET /healthz` は準備ができていれば 204 を返す。

| 操作 | 返すもの |
| --- | --- |
| `POST /thumbnail?orientation=<1〜8>` | 長辺 512px 以下の WebP（品質 80） |
| `POST /square?orientation=<1〜8>` | 中央を正方形に切り抜いた、一辺 800px 以下の JPEG（品質 85）。透明な部分は白にする |

- 本文に画像（JPEG・PNG・WebP・GIF）をそのまま入れる。動く画像は 1 枚目を使う。小さい画像は拡大しない
- `orientation` は EXIF の Orientation。画像の中の EXIF は読まない。メインアプリが写真を保存するときに読んでいて
  （`src/features/media/domain/exif.ts`）、同じ処理を 2 つの言語で持たないため。省略すると 1（そのままの向き）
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
| 503 | `busy` | ほかの画像を処理している |
| 504 | `timeout` | 30 秒で終わらなかった |

4xx は、同じ画像を何度送っても変わらない。503 は後でやり直せる。

### 上限

小さいファイルでも、展開すると大量のメモリを使わせることができる。画素のメモリを取る前に、ヘッダーの寸法で断る。

- 画素数は 5,000 万まで。4 色（CMYK）の JPEG は 2,500 万まで。一辺は 65,535px まで（縮小の処理は、辺の長さの分だけ
  中間のメモリを使う）
- 処理は 30 秒まで、同時に 1 枚だけ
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
