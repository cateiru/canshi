# 画像処理（`packages/image`）

#933 の段階 4。使い方・上限・開発のしかたは [`packages/image/README.md`](../../packages/image/README.md) にある。

## 決めたこと

- **決定** 画像処理だけを Go のコンテナで行い、バックエンド全体は TypeScript のままにする（#933）
- コンテナは D1・R2 に触らず、画像を受け取って返すだけにする。プレビューから本番の `canshi-image` を呼んでも、データが混ざらない
- EXIF の向きは、コンテナではなくメインアプリが読んで渡す。写真を保存するときにメタデータを消しながら読んでおり、同じ処理を
  2 つの言語で持たないため
- **要確認** 画素数の上限は 5,000 万（#971）。4,800 万画素のスマートフォンの写真を通し、`basic`（1GiB）に収まる値にした

## ハマりどころ

- `gen2brain/webp` は `-tags nodynamic` を付けないと動的リンクになり、distroless の static のイメージで起動しない
- `gen2brain/webp` の `Decode` は、WebP の YCbCr（16〜235 の範囲）を、0〜255 が前提の `image.YCbCr` にそのまま入れて返す。
  直さないと、WebP の写真だけ白っぽくなる（`decode.go` の `expandRange`）
- `x/image/draw` の `CatmullRom` は、元の画素の数だけ時間とメモリを使う。大きい JPEG では先に整数分の 1 に縮める
  （`shrink.go`）。4,800 万画素で 9 秒が 3 秒になった
- 標準の `image/jpeg` は、プログレッシブ JPEG の係数を 1 画素に 12 バイトで持つ。上限を決めるのは、ふつうの写真ではなくこの形
- `image/gif` の `DecodeAll` や WebP の `DecodeAll` は、コマの数だけメモリを使う。1 枚目だけを読む `Decode` を使う
