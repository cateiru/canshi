package main

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"image"
	"image/color"
	"net/http"
	"testing"

	"github.com/gen2brain/h265/heic"
)

func encodeHEIC(t testing.TB, img image.Image, options heic.EncodeOptions) []byte {
	t.Helper()
	if options.Quality == 0 {
		options.Quality = 90
	}
	var b bytes.Buffer
	if err := heic.Encode(&b, img, options); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

// rotateHEIC は、反時計回りに 90 度 × turns 回して表示する決まり（irot）を付ける。エンコーダーでは付けられないため、
// 読むときに使わない、1 色のビット数の箱（pixi）を書き換える
func rotateHEIC(t testing.TB, body []byte, turns byte) []byte {
	t.Helper()
	i := bytes.Index(body, []byte("pixi"))
	if i < 0 {
		t.Fatal("pixi がありません")
	}
	out := bytes.Clone(body)
	copy(out[i:], "irot")
	out[i+4] = turns
	return out
}

// exifWithOrientation6 は、時計回りに 90 度回して表示するという向きだけを書いた EXIF
func exifWithOrientation6() []byte {
	return []byte("MM\x00\x2a\x00\x00\x00\x08\x00\x01\x01\x12\x00\x03\x00\x00\x00\x01\x00\x06\x00\x00\x00\x00\x00\x00")
}

func TestHEICToJPEG(t *testing.T) {
	h := newTestHandler()
	img := quadrants(320, 160, red, green, blue, yellow)
	upright := [4]color.RGBA{red, green, blue, yellow}
	clockwise := [4]color.RGBA{blue, red, yellow, green}
	for _, tt := range []struct {
		name          string
		body          []byte
		width, height int
		want          [4]color.RGBA
	}{
		{"1 枚", encodeHEIC(t, img, heic.EncodeOptions{}), 320, 160, upright},
		{"タイルに分かれたもの（iPhone の写真の形）", encodeHEIC(t, img, heic.EncodeOptions{Tile: 64}), 320, 160, upright},
		{"1 色 10 ビット", encodeHEIC(t, img, heic.EncodeOptions{BitDepth: 10}), 320, 160, upright},
		{"時計回りに 90 度", rotateHEIC(t, encodeHEIC(t, img, heic.EncodeOptions{}), 3), 160, 320, clockwise},
		{"1 色 10 ビットで、時計回りに 90 度", rotateHEIC(t, encodeHEIC(t, img, heic.EncodeOptions{BitDepth: 10}), 3), 160, 320, clockwise},
		// iPhone の写真は、入れ物と EXIF の両方に同じ向きを書く。両方を使うと回しすぎる
		{"入れ物と EXIF の両方の向き", rotateHEIC(t, encodeHEIC(t, img, heic.EncodeOptions{Exif: exifWithOrientation6()}), 3), 160, 320, clockwise},
	} {
		t.Run(tt.name, func(t *testing.T) {
			got := assertImage(t, post(h, "/jpeg", tt.body), "image/jpeg", tt.width, tt.height)
			assertQuadrants(t, got, tt.want)
		})
	}
}

func TestHEICThumbnailAndSquare(t *testing.T) {
	h := newTestHandler()
	body := rotateHEIC(t, encodeHEIC(t, quadrants(1200, 900, red, red, red, red), heic.EncodeOptions{}), 1)
	assertColor(t, assertImage(t, post(h, "/thumbnail", body), "image/webp", 384, 512), 10, 10, red)
	assertColor(t, assertImage(t, post(h, "/square", body), "image/jpeg", 800, 800), 10, 10, red)
}

// 撮影した場所などの情報を残さず、色の決まりだけを引き継ぐ
func TestJPEGMetadata(t *testing.T) {
	// 1 つの区画に入りきらない大きさにして、分けて書けることも確かめる
	icc := bytes.Repeat([]byte("canshi-icc"), 10_000)
	secret := []byte("GPS 35.0 135.0")
	body := encodeHEIC(t, quadrants(64, 64, red, green, blue, yellow), heic.EncodeOptions{
		ICC: icc, Exif: append(exifWithOrientation6(), secret...), XMP: secret,
	})
	if !bytes.Contains(body, secret) {
		t.Fatal("元の画像に、消すべき情報が入っていません")
	}
	w := post(newTestHandler(), "/jpeg", body)
	jpegBody := bytes.Clone(w.Body.Bytes())
	assertImage(t, w, "image/jpeg", 64, 64)
	if bytes.Contains(jpegBody, secret) || bytes.Contains(jpegBody, []byte("Exif")) {
		t.Error("撮影の情報が残っています")
	}
	if got := readICC(t, jpegBody); !bytes.Equal(got, icc) {
		t.Errorf("ICC プロファイルが違います: %d バイト、want %d バイト", len(got), len(icc))
	}
}

// readICC は、JPEG の区画をたどって ICC プロファイルを読む
func readICC(t *testing.T, body []byte) []byte {
	t.Helper()
	var icc []byte
	for i := 2; i+4 <= len(body) && body[i] == 0xff && body[i+1] != 0xda; {
		length := int(binary.BigEndian.Uint16(body[i+2:]))
		payload := body[i+4 : i+2+length]
		if body[i+1] == 0xe2 && bytes.HasPrefix(payload, []byte(iccMarker)) {
			icc = append(icc, payload[len(iccMarker)+2:]...)
		}
		i += 2 + length
	}
	return icc
}

func TestICCTooLarge(t *testing.T) {
	if got := iccSegments(make([]byte, maxICCChunk*maxICCChunks+1)); got != nil {
		t.Errorf("区画に入りきらないものを付けています: %d バイト", len(got))
	}
	if got := iccSegments(nil); got != nil {
		t.Errorf("ないものを付けています: %d バイト", len(got))
	}
}

func TestJPEGTransparency(t *testing.T) {
	body := encodeHEIC(t, quadrants(128, 128, none, red, none, red), heic.EncodeOptions{})
	got := assertImage(t, post(newTestHandler(), "/jpeg", body), "image/jpeg", 128, 128)
	assertColor(t, got, 32, 32, color.RGBA{255, 255, 255, 255})
	assertColor(t, got, 96, 32, red)
}

func TestIsHEIC(t *testing.T) {
	for _, tt := range []struct {
		name string
		head string
		want bool
	}{
		{"先頭のブランド", "\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic", true},
		{"10 ビット", "\x00\x00\x00\x18ftypheix\x00\x00\x00\x00mif1heix", true},
		{"互換ブランド", "\x00\x00\x00\x18ftypmif1\x00\x00\x00\x00mif1heic", true},
		{"AVIF", "\x00\x00\x00\x18ftypavif\x00\x00\x00\x00mif1avif", false},
		{"入れ物の種類だけ", "\x00\x00\x00\x14ftypmif1\x00\x00\x00\x00mif1", false},
		{"箱の外にある文字", "\x00\x00\x00\x14ftypmif1\x00\x00\x00\x00mif1heic", false},
		{"動画", "\x00\x00\x00\x18ftypisom\x00\x00\x00\x00isommp41", false},
		{"短い", "\x00\x00\x00\x0cftypheic", false},
	} {
		if got := isHEIC([]byte(tt.head)); got != tt.want {
			t.Errorf("%s: %v, want %v", tt.name, got, tt.want)
		}
	}
}

func TestRejectsBrokenHEIC(t *testing.T) {
	photo := encodeHEIC(t, quadrants(640, 480, red, green, blue, yellow), heic.EncodeOptions{Tile: 64})
	// 寸法の箱（ispe）の幅だけを、上限を超える大きさにする
	huge := bytes.Clone(photo)
	for i := 0; ; {
		at := bytes.Index(huge[i:], []byte("ispe"))
		if at < 0 {
			break
		}
		i += at + 4
		binary.BigEndian.PutUint32(huge[i+4:], 1_000_000)
	}
	h := newTestHandler()
	for _, tt := range []struct {
		name string
		body []byte
		code string
	}{
		{"入れ物の種類しかない", []byte("\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic"), "invalid_image"},
		{"途中で切れた", photo[:len(photo)/2], "invalid_image"},
		{"寸法が極端に大きい", huge, "too_many_pixels"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			w := post(h, "/jpeg", tt.body)
			if w.Code != http.StatusUnprocessableEntity || errorCode(t, w.Body.Bytes()) != tt.code {
				t.Errorf("status = %d, body = %s", w.Code, w.Body)
			}
		})
	}
}

// タイルを 1 枚読むたびに期限を確かめる。読む量にも上限がある
func TestHEICReaderLimits(t *testing.T) {
	body := encodeHEIC(t, quadrants(640, 480, red, green, blue, yellow), heic.EncodeOptions{Tile: 64})

	ctx, cancel := context.WithCancel(context.Background())
	r := newContextReader(ctx, body)
	r.remaining = int64(len(body)) / 2
	if _, err := decodeHEIC(r); err == nil {
		t.Error("読める量の上限を超えても、エラーになりません")
	}
	if _, err := decodeHEIC(newContextReader(ctx, body)); err != nil {
		t.Errorf("ふつうの写真が、読める量の上限に当たりました: %v", err)
	}
	cancel()
	if _, err := decodeHEIC(newContextReader(ctx, body)); !errors.Is(err, context.Canceled) {
		t.Errorf("err = %v, want %v", err, context.Canceled)
	}
}

func FuzzHEIC(f *testing.F) {
	img := quadrants(64, 64, red, green, blue, none)
	f.Add(encodeHEIC(f, img, heic.EncodeOptions{Tile: 32, Exif: exifWithOrientation6()}))
	f.Add(rotateHEIC(f, encodeHEIC(f, img, heic.EncodeOptions{BitDepth: 10}), 1))
	h := newTestHandler()
	f.Fuzz(func(t *testing.T, body []byte) {
		if w := post(h, "/jpeg", body); w.Code >= 500 {
			t.Errorf("status = %d, body = %s", w.Code, w.Body)
		}
	})
}
