package main

import (
	"bytes"
	"compress/zlib"
	"encoding/binary"
	"hash/crc32"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"testing"
)

// テストで使う画像を作る。大きい画像は画素を作らずに、ファイルを直に組み立てる

var (
	red    = color.RGBA{255, 0, 0, 255}
	green  = color.RGBA{0, 255, 0, 255}
	blue   = color.RGBA{0, 0, 255, 255}
	yellow = color.RGBA{255, 255, 0, 255}
	none   = color.RGBA{}
)

// quadrants は、左上・右上・左下・右下を違う色で塗った画像。向きを確かめるのに使う
func quadrants(width, height int, topLeft, topRight, bottomLeft, bottomRight color.RGBA) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, width, height))
	for y := range height {
		for x := range width {
			c := topLeft
			switch {
			case y < height/2 && x >= width/2:
				c = topRight
			case y >= height/2 && x < width/2:
				c = bottomLeft
			case y >= height/2:
				c = bottomRight
			}
			img.SetRGBA(x, y, c)
		}
	}
	return img
}

func encodePNG(t testing.TB, img image.Image) []byte {
	t.Helper()
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func encodeJPEG(t testing.TB, img image.Image) []byte {
	t.Helper()
	var b bytes.Buffer
	if err := jpeg.Encode(&b, img, &jpeg.Options{Quality: 90}); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func pngChunk(name string, data []byte) []byte {
	chunk := binary.BigEndian.AppendUint32(nil, uint32(len(data)))
	body := append([]byte(name), data...)
	chunk = append(chunk, body...)
	return binary.BigEndian.AppendUint32(chunk, crc32.ChecksumIEEE(body))
}

// pngHeader は、画素のデータを持たない PNG。寸法だけを確かめるのに使う
func pngHeader(width, height int, depth, colorType byte) []byte {
	ihdr := binary.BigEndian.AppendUint32(nil, uint32(width))
	ihdr = binary.BigEndian.AppendUint32(ihdr, uint32(height))
	ihdr = append(ihdr, depth, colorType, 0, 0, 0)
	return append([]byte("\x89PNG\r\n\x1a\n"), pngChunk("IHDR", ihdr)...)
}

// flatDeepPNG は、すべて 0 の 16 ビット RGBA の PNG。展開すると 1 画素に 8 バイトを使う
func flatDeepPNG(t testing.TB, width, height int) []byte {
	t.Helper()
	var data bytes.Buffer
	z, err := zlib.NewWriterLevel(&data, zlib.BestSpeed)
	if err != nil {
		t.Fatal(err)
	}
	row := make([]byte, 1+width*8)
	for range height {
		if _, err := z.Write(row); err != nil {
			t.Fatal(err)
		}
	}
	if err := z.Close(); err != nil {
		t.Fatal(err)
	}
	const depth16, rgba = 16, 6
	out := append(pngHeader(width, height, depth16, rgba), pngChunk("IDAT", data.Bytes())...)
	return append(out, pngChunk("IEND", nil)...)
}

// flatProgressiveJPEG は、色を間引かない（4:4:4）単色のプログレッシブ JPEG。
// 標準のデコーダーがいちばんメモリを使う形
func flatProgressiveJPEG(width, height, components int) []byte {
	segment := func(marker byte, payload []byte) []byte {
		s := []byte{0xff, marker}
		s = binary.BigEndian.AppendUint16(s, uint16(len(payload)+2))
		return append(s, payload...)
	}
	out := []byte{0xff, 0xd8}
	if components == 4 {
		// 4 色の JPEG は、Adobe の印がないと読めない
		out = append(out, segment(0xee, []byte("Adobe\x00\x64\x00\x00\x00\x00\x00"))...)
	}
	out = append(out, segment(0xdb, append([]byte{0}, bytes.Repeat([]byte{1}, 64)...))...)

	sof := []byte{8}
	sof = binary.BigEndian.AppendUint16(sof, uint16(height))
	sof = binary.BigEndian.AppendUint16(sof, uint16(width))
	sof = append(sof, byte(components))
	sos := []byte{byte(components)}
	for id := range components {
		sof = append(sof, byte(id+1), 0x11, 0)
		sos = append(sos, byte(id+1), 0)
	}
	out = append(out, segment(0xc2, sof)...)
	// 符号が 1 つ（長さ 1 の「0」が値 0）だけのハフマン表。データはすべて 0 のビットになる
	table := append([]byte{0, 1}, make([]byte, 15)...)
	out = append(out, segment(0xc4, append(table, 0))...)
	// DC 成分だけの 1 回の走査
	out = append(out, segment(0xda, append(sos, 0, 0, 0))...)
	blocks := ((width + 7) / 8) * ((height + 7) / 8) * components
	out = append(out, make([]byte, blocks/8+1)...)
	return append(out, 0xff, 0xd9)
}
