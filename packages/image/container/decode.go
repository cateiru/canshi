package main

import (
	"bytes"
	"context"
	"image"
	"image/color"
	"image/draw"
	"image/gif"
	"image/jpeg"
	"image/png"
	"io"
	"math"

	"github.com/gen2brain/h265/heic"
	"github.com/gen2brain/webp"
)

const (
	// maxPixels は受け付ける画素数の上限。4,800 万画素のスマートフォンの写真を扱えるようにする。
	//
	// いちばんメモリを使うのは、色を間引かない（4:4:4）プログレッシブ JPEG で、標準のデコーダーが
	// 1 画素に約 15 バイトを使う。この画素数なら約 750MB で、basic（1GiB）に収まる
	maxPixels = 50_000_000

	// maxCMYKPixels は 4 色の JPEG の上限。1 画素に約 20 バイトに加えて、色を直すための写しも作るため、半分にする
	maxCMYKPixels = maxPixels / 2

	// maxEdge は一辺の長さの上限。JPEG・GIF で表せる長さと同じ。縮小の処理は、辺の長さの分だけ中間のメモリを使うため、
	// 1px × 2,000 万px のような画像は、画素数が上限に収まっていても 1GiB を超える
	maxEdge = 65_535

	// maxDeepHEICPixels は、1 色が 8 ビットを超える HEIC の上限。読むときに 1 画素に 8 バイトを使い、向きを直すときに
	// もう 1 枚分を使うため、半分にする
	maxDeepHEICPixels = maxPixels / 2
)

// format は受け付ける画像の形式。メインアプリが受け付ける形式（src/features/media/domain/mimeSniff.ts）と揃える
type format struct {
	name         string
	matches      func(head []byte) bool
	decodeConfig func(io.Reader) (image.Config, error)
	decode       func(*contextReader) (*picture, error)
}

// picture は読んだ画像
type picture struct {
	img image.Image
	// icc は画像が持つ色の決まり（ICC プロファイル）。HEIC のときだけ読む
	icc []byte
	// heic は HEIC か。読むときに正しい向きに直すため、縦横がヘッダーの寸法と入れ替わることがある
	heic bool
}

// pixelsOnly は、画素だけを読むデコーダーを format の decode に合わせる
func pixelsOnly(decode func(io.Reader) (image.Image, error)) func(*contextReader) (*picture, error) {
	return func(r *contextReader) (*picture, error) {
		img, err := decode(r)
		return &picture{img: img}, err
	}
}

var formats = []format{
	{"jpeg", hasPrefix("\xff\xd8\xff"), jpeg.DecodeConfig, pixelsOnly(jpeg.Decode)},
	{"png", hasPrefix("\x89PNG\r\n\x1a\n"), png.DecodeConfig, pixelsOnly(png.Decode)},
	// 動く画像は 1 枚目だけを使う。すべてのコマを読む DecodeAll は、コマの数だけメモリを使うため呼ばない
	{"gif", hasPrefix("GIF8"), gif.DecodeConfig, pixelsOnly(gif.Decode)},
	{"webp", isWebP, webp.DecodeConfig, pixelsOnly(decodeWebP)},
	{"heic", isHEIC, heic.DecodeConfig, decodeHEIC},
}

func hasPrefix(prefix string) func([]byte) bool {
	return func(head []byte) bool { return bytes.HasPrefix(head, []byte(prefix)) }
}

func isWebP(head []byte) bool {
	return len(head) >= 12 && string(head[:4]) == "RIFF" && string(head[8:12]) == "WEBP"
}

// decodeWebP は WebP を読む。透明な部分がなければ、透明度を外した形で返す
// （縮小の処理に、透明度のある形のための速い経路がないため）
func decodeWebP(r io.Reader) (image.Image, error) {
	decoded, err := webp.Decode(r)
	if err != nil {
		return nil, err
	}
	// 動く画像は RGBA で返る
	img, ok := decoded.(*image.NYCbCrA)
	if !ok {
		return decoded, nil
	}
	expandRange(&img.YCbCr)
	if img.Opaque() {
		return &img.YCbCr, nil
	}
	return img, nil
}

// expandRange は、WebP の YCbCr（明るさ 16〜235・色 16〜240）を、Go の image.YCbCr が前提にする
// 0〜255 に広げる。ライブラリはそのままの値を入れて返すため、直さないと白っぽく薄い色になる
func expandRange(img *image.YCbCr) {
	var luma, chroma [256]uint8
	for i := range 256 {
		luma[i] = clamp(float64(i-16) * 255 / 219)
		chroma[i] = clamp(float64(i-128)*255/224 + 128)
	}
	for i, v := range img.Y {
		img.Y[i] = luma[v]
	}
	for i, v := range img.Cb {
		img.Cb[i] = chroma[v]
	}
	for i, v := range img.Cr {
		img.Cr[i] = chroma[v]
	}
}

func clamp(v float64) uint8 { return uint8(math.Round(min(max(v, 0), 255))) }

func detectFormat(data []byte) (format, bool) {
	for _, f := range formats {
		if f.matches(data) {
			return f, true
		}
	}
	return format{}, false
}

// decodeImage は、寸法を確かめてから画像を読む。画素数の上限を超えるものは、画素のためのメモリを取る前に断る
func decodeImage(ctx context.Context, data []byte) (*picture, format, error) {
	f, ok := detectFormat(data)
	if !ok {
		return nil, format{}, errUnsupportedFormat
	}
	config, err := f.decodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, f, errInvalidImage
	}
	if err := checkDimensions(config, f.maxPixels(config.ColorModel)); err != nil {
		return nil, f, err
	}
	pic, err := f.decode(newContextReader(ctx, data))
	if ctx.Err() != nil {
		return nil, f, errTimeout
	}
	if err != nil {
		return nil, f, errInvalidImage
	}
	if !pic.heic {
		pic.img = onCanvas(pic.img, config)
	}
	return pic, f, nil
}

// maxPixels は、その形式と色の表し方で受け付ける画素数の上限
func (f format) maxPixels(model color.Model) int {
	switch {
	case model == color.CMYKModel:
		return maxCMYKPixels
	case f.name == "heic" && model == color.NRGBA64Model:
		return maxDeepHEICPixels
	}
	return maxPixels
}

func checkDimensions(config image.Config, limit int) error {
	if config.Width <= 0 || config.Height <= 0 {
		return errInvalidImage
	}
	if max(config.Width, config.Height) > maxEdge {
		return errTooManyPixels
	}
	// 掛け算があふれないよう、割り算で比べる
	if config.Width > limit/config.Height {
		return errTooManyPixels
	}
	return nil
}

// onCanvas は、画像全体より小さいコマ（GIF の 1 枚目など）を、画像全体の大きさの透明な台紙に置く
func onCanvas(img image.Image, config image.Config) image.Image {
	canvas := image.Rect(0, 0, config.Width, config.Height)
	if img.Bounds() == canvas {
		return img
	}
	placed := image.NewRGBA(canvas)
	draw.Draw(placed, img.Bounds(), img, img.Bounds().Min, draw.Src)
	return placed
}

// contextReader は、期限を過ぎたら読み取りを失敗させる。どのデコーダーも途中で止められないが、読みながらデコードするため、
// 続きを渡さなければそこで終わる。
//
// HEIC のデコーダーは、ReadAt と Seek があると、タイルを 1 枚デコードするごとに必要な部分だけを読む。小さいファイルでも、
// 同じ部分を何度も指すと際限なく読ませることができるため、読める量にも上限を付ける
type contextReader struct {
	*bytes.Reader
	ctx       context.Context
	remaining int64
}

// maxReadRatio は、ReadAt で読める量の上限（ファイルの大きさの何倍か）。ふつうの写真では、ほぼ 1 回ずつしか読まない
const maxReadRatio = 4

func newContextReader(ctx context.Context, data []byte) *contextReader {
	return &contextReader{bytes.NewReader(data), ctx, int64(len(data)) * maxReadRatio}
}

func (r *contextReader) Read(p []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	return r.Reader.Read(p)
}

func (r *contextReader) ReadAt(p []byte, off int64) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, err
	}
	if r.remaining -= int64(len(p)); r.remaining < 0 {
		return 0, errInvalidImage
	}
	return r.Reader.ReadAt(p, off)
}
