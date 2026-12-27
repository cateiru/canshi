package main

import (
	"encoding/binary"
	"image"
	"slices"

	"github.com/gen2brain/h265/heic"
)

// isHEIC は、iPhone などの写真の HEIC かを見分ける。判定はメインアプリ（src/features/media/domain/mimeSniff.ts）と揃える。
// 同じ入れ物を使う AVIF や、写真でない HEIF（連写など）は対象にしない
func isHEIC(head []byte) bool {
	if len(head) < 16 || string(head[4:8]) != "ftyp" {
		return false
	}
	// 先頭のブランドが、入れ物の種類だけを表す mif1 のこともある。互換ブランド（16 バイト目以降）も見る
	brands := []string{string(head[8:12])}
	end := min(int(binary.BigEndian.Uint32(head)), len(head))
	for i := 16; i+4 <= end; i += 4 {
		brands = append(brands, string(head[i:i+4]))
	}
	return slices.Contains(brands, "heic") || slices.Contains(brands, "heix")
}

// decodeHEIC は HEIC を読み、正しい向きに直して返す。向きは、EXIF ではなく HEIC の入れ物が持つ値に従う
// （両方が書かれた写真でも、EXIF の値は使わない決まり）。
//
// デコーダーのゴルーチンの中の panic は、サーバーごと止めてしまう。呼び出したゴルーチンだけで動くよう Threads を 1 にする
func decodeHEIC(r *contextReader) (*picture, error) {
	img, info, err := heic.DecodeColor(r, heic.Options{AutoRotate: true, FrameSizeLimit: maxPixels, Threads: 1})
	if err != nil {
		return nil, err
	}
	img = toEightBits(img)
	// ヘッダーと中身の寸法が違うことがあるため、読んだ後の寸法でも確かめる
	size := img.Bounds().Size()
	if err := checkDimensions(image.Config{Width: size.X, Height: size.Y}, maxPixels); err != nil {
		return nil, err
	}
	return &picture{img: img, icc: info.ICCP, heic: true}, nil
}

// toEightBits は、1 色 8 ビットにする。透明な部分がなければ、JPEG にする処理の速い経路を使える image.RGBA で返す。
// メモリを増やさないよう、受け取った画像の画素を書き換えて使う
func toEightBits(img image.Image) image.Image {
	if deep, ok := img.(*image.NRGBA64); ok {
		// 上の桁（先頭のバイト）だけを残す
		pix := deep.Pix[:len(deep.Pix)/2]
		for i := range pix {
			pix[i] = deep.Pix[i*2]
		}
		img = &image.NRGBA{Pix: pix, Stride: deep.Stride / 2, Rect: deep.Rect}
	}
	if m, ok := img.(*image.NRGBA); ok && m.Opaque() {
		return &image.RGBA{Pix: m.Pix, Stride: m.Stride, Rect: m.Rect}
	}
	return img
}
