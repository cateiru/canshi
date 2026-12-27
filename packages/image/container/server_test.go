package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"image"
	"image/color"
	"image/gif"
	"image/jpeg"
	"log/slog"
	"math/rand/v2"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"

	"github.com/gen2brain/webp"
)

func newTestHandler() http.Handler {
	return newHandler(slog.New(slog.DiscardHandler))
}

func post(h http.Handler, path string, body []byte) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest(http.MethodPost, path, bytes.NewReader(body)))
	return w
}

func errorCode(t *testing.T, body []byte) string {
	t.Helper()
	var parsed struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		t.Fatalf("エラーの本文を読めません: %v (%q)", err, body)
	}
	return parsed.Error.Code
}

// assertImage は、応答の寸法のヘッダーと中身が合っていることも確かめる
func assertImage(t *testing.T, w *httptest.ResponseRecorder, contentType string, width, height int) image.Image {
	t.Helper()
	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", w.Code, w.Body)
	}
	if got := w.Header().Get("Content-Type"); got != contentType {
		t.Errorf("Content-Type = %q, want %q", got, contentType)
	}
	decode := decodeWebP
	if contentType == "image/jpeg" {
		decode = jpeg.Decode
	}
	img, err := decode(w.Body)
	if err != nil {
		t.Fatal(err)
	}
	if size := img.Bounds().Size(); size != image.Pt(width, height) {
		t.Errorf("寸法 = %v, want %d×%d", size, width, height)
	}
	if w.Header().Get("X-Image-Width") != strconv.Itoa(width) || w.Header().Get("X-Image-Height") != strconv.Itoa(height) {
		t.Errorf("寸法のヘッダーが違います: %v", w.Header())
	}
	return img
}

// assertColor は、圧縮で少し変わることを見込んで色を比べる
func assertColor(t *testing.T, img image.Image, x, y int, want color.RGBA) {
	t.Helper()
	got := color.RGBAModel.Convert(img.At(x, y)).(color.RGBA)
	near := func(a, b uint8) bool { return max(a, b)-min(a, b) <= 12 }
	if !near(got.R, want.R) || !near(got.G, want.G) || !near(got.B, want.B) || !near(got.A, want.A) {
		t.Errorf("(%d, %d) の色 = %v, want %v", x, y, got, want)
	}
}

func assertQuadrants(t *testing.T, img image.Image, want [4]color.RGBA) {
	t.Helper()
	w, h := img.Bounds().Dx(), img.Bounds().Dy()
	assertColor(t, img, w/4, h/4, want[0])
	assertColor(t, img, w*3/4, h/4, want[1])
	assertColor(t, img, w/4, h*3/4, want[2])
	assertColor(t, img, w*3/4, h*3/4, want[3])
}

func TestThumbnailSize(t *testing.T) {
	h := newTestHandler()
	for _, tt := range []struct {
		name                  string
		width, height         int
		orientation           string
		wantWidth, wantHeight int
	}{
		{"横長", 1200, 900, "", 512, 384},
		{"縦長", 900, 1200, "1", 384, 512},
		{"小さい画像は拡大しない", 100, 50, "1", 100, 50},
		{"細長くても 1px は残す", 2000, 1, "1", 512, 1},
		{"90 度回すと縦横が入れ替わる", 1200, 900, "6", 384, 512},
	} {
		t.Run(tt.name, func(t *testing.T) {
			img := quadrants(tt.width, tt.height, red, red, red, red)
			w := post(h, "/thumbnail?orientation="+tt.orientation, encodePNG(t, img))
			assertImage(t, w, "image/webp", tt.wantWidth, tt.wantHeight)
			if w.Header().Get("Server-Timing") == "" {
				t.Error("Server-Timing がありません")
			}
		})
	}
}

// 期待する並びは、photon で作っていたときと同じ
func TestOrientation(t *testing.T) {
	h := newTestHandler()
	body := encodePNG(t, quadrants(80, 40, red, green, blue, yellow))
	// JPEG は 16px ごとに色をまとめるため、境目がまとまりの途中に来ない大きさにする
	larger := encodePNG(t, quadrants(320, 160, red, green, blue, yellow))
	for orientation, want := range map[int][4]color.RGBA{
		1: {red, green, blue, yellow},
		2: {green, red, yellow, blue},
		3: {yellow, blue, green, red},
		4: {blue, yellow, red, green},
		5: {red, blue, green, yellow},
		6: {blue, red, yellow, green},
		7: {yellow, green, blue, red},
		8: {green, yellow, red, blue},
	} {
		t.Run(strconv.Itoa(orientation), func(t *testing.T) {
			width, height := 80, 40
			if orientation >= 5 {
				width, height = 40, 80
			}
			w := post(h, "/thumbnail?orientation="+strconv.Itoa(orientation), body)
			assertQuadrants(t, assertImage(t, w, "image/webp", width, height), want)
			// 正方形の切り抜きでも、同じ向きになる
			w = post(h, "/square?orientation="+strconv.Itoa(orientation), larger)
			assertQuadrants(t, assertImage(t, w, "image/jpeg", 160, 160), want)
		})
	}
}

func TestFormats(t *testing.T) {
	h := newTestHandler()
	img := quadrants(64, 64, red, green, blue, yellow)

	var webpBody, lossless bytes.Buffer
	if err := webp.Encode(&webpBody, img, webp.Options{Quality: 90}); err != nil {
		t.Fatal(err)
	}
	if err := webp.Encode(&lossless, img, webp.Options{Lossless: true}); err != nil {
		t.Fatal(err)
	}
	palette := color.Palette{red, green, blue, yellow, none}
	first := image.NewPaletted(image.Rect(0, 0, 64, 64), palette)
	for y := range 64 {
		for x := range 64 {
			first.Set(x, y, img.At(x, y))
		}
	}
	second := image.NewPaletted(image.Rect(0, 0, 64, 64), palette)
	var gifBody bytes.Buffer
	if err := gif.EncodeAll(&gifBody, &gif.GIF{Image: []*image.Paletted{first, second}, Delay: []int{10, 10}}); err != nil {
		t.Fatal(err)
	}

	for name, body := range map[string][]byte{
		"JPEG":          encodeJPEG(t, img),
		"PNG":           encodePNG(t, img),
		"WebP":          webpBody.Bytes(),
		"WebP（可逆）":      lossless.Bytes(),
		"動く GIF の 1 枚目": gifBody.Bytes(),
	} {
		t.Run(name, func(t *testing.T) {
			got := assertImage(t, post(h, "/thumbnail", body), "image/webp", 64, 64)
			assertQuadrants(t, got, [4]color.RGBA{red, green, blue, yellow})
		})
	}
}

func TestAnimatedWebPUsesFirstFrame(t *testing.T) {
	var body bytes.Buffer
	frames := []image.Image{quadrants(32, 32, red, red, red, red), quadrants(32, 32, blue, blue, blue, blue)}
	if err := webp.EncodeAll(&body, &webp.WEBP{Image: frames, Delay: []int{100, 100}}); err != nil {
		t.Fatal(err)
	}
	got := assertImage(t, post(newTestHandler(), "/thumbnail", body.Bytes()), "image/webp", 32, 32)
	assertColor(t, got, 16, 16, red)
}

func TestGIFFrameSmallerThanCanvas(t *testing.T) {
	palette := color.Palette{none, red}
	frame := image.NewPaletted(image.Rect(20, 20, 40, 40), palette)
	for i := range frame.Pix {
		frame.Pix[i] = 1
	}
	var body bytes.Buffer
	if err := gif.EncodeAll(&body, &gif.GIF{
		Image: []*image.Paletted{frame}, Delay: []int{0},
		Config: image.Config{ColorModel: palette, Width: 40, Height: 40},
	}); err != nil {
		t.Fatal(err)
	}
	got := assertImage(t, post(newTestHandler(), "/thumbnail", body.Bytes()), "image/webp", 40, 40)
	assertColor(t, got, 30, 30, red)
	if _, _, _, a := got.At(5, 5).RGBA(); a != 0 {
		t.Errorf("コマのない部分が透明ではありません: a = %d", a)
	}
}

func TestTransparency(t *testing.T) {
	h := newTestHandler()
	body := encodePNG(t, quadrants(1000, 1000, none, red, none, red))
	thumbnail := assertImage(t, post(h, "/thumbnail", body), "image/webp", 512, 512)
	if _, _, _, a := thumbnail.At(100, 100).RGBA(); a != 0 {
		t.Errorf("サムネイルの透明な部分が残っていません: a = %d", a)
	}
	square := assertImage(t, post(h, "/square", body), "image/jpeg", 800, 800)
	assertColor(t, square, 100, 100, color.RGBA{255, 255, 255, 255})
	assertColor(t, square, 700, 100, red)
}

func TestSquareCropsCenter(t *testing.T) {
	// 左右の端（切り抜きの外）だけ色を変える
	img := quadrants(300, 100, green, green, green, green)
	for y := range 100 {
		for x := range 100 {
			img.SetRGBA(x, y, red)
			img.SetRGBA(x+200, y, blue)
		}
	}
	got := assertImage(t, post(newTestHandler(), "/square", encodePNG(t, img)), "image/jpeg", 100, 100)
	for _, x := range []int{8, 50, 92} {
		assertColor(t, got, x, 50, green)
	}
}

// 送られてきたものがどれだけ壊れていても、応答を返し、次の画像を処理できる
func TestRejects(t *testing.T) {
	photo := encodeJPEG(t, quadrants(640, 480, red, green, blue, yellow))
	picture := encodePNG(t, quadrants(640, 480, red, green, blue, yellow))
	noise := make([]byte, 4096)
	random := rand.New(rand.NewPCG(1, 2))
	for i := range noise {
		noise[i] = byte(random.Uint32())
	}

	h := newTestHandler()
	for _, tt := range []struct {
		name   string
		path   string
		body   []byte
		status int
		code   string
	}{
		{"空", "/thumbnail", nil, 415, "unsupported_format"},
		{"画像でない", "/thumbnail", []byte("<svg></svg>"), 415, "unsupported_format"},
		{"AVIF", "/thumbnail", []byte("\x00\x00\x00\x18ftypavif\x00\x00\x00\x00mif1avif"), 415, "unsupported_format"},
		{"HEIC でないものの変換", "/jpeg", photo, 415, "unsupported_format"},
		{"大きすぎるファイル", "/thumbnail", make([]byte, maxBodyBytes+1), 413, "too_large"},
		{"向きの値がおかしい", "/thumbnail?orientation=9", photo, 400, "bad_request"},
		{"途中で切れた JPEG", "/thumbnail", photo[:len(photo)/2], 422, "invalid_image"},
		{"ヘッダーしかない JPEG", "/thumbnail", photo[:4], 422, "invalid_image"},
		{"途中で切れた PNG", "/square", picture[:len(picture)/2], 422, "invalid_image"},
		{"中身がおかしい JPEG", "/thumbnail", append([]byte("\xff\xd8\xff"), noise...), 422, "invalid_image"},
		{"中身がおかしい WebP", "/thumbnail", append([]byte("RIFF\x00\x10\x00\x00WEBPVP8 "), noise...), 422, "invalid_image"},
		{"寸法が 0", "/thumbnail", pngHeader(0, 0, 8, 6), 422, "invalid_image"},
		{"寸法が極端に大きい", "/thumbnail", pngHeader(60_000, 60_000, 8, 6), 422, "too_many_pixels"},
		{"寸法が符号の限界", "/thumbnail", pngHeader(1<<31-1, 1<<31-1, 8, 6), 422, ""},
		{"上限を 1 行だけ超える", "/square", pngHeader(10_000, 5_001, 8, 2), 422, "too_many_pixels"},
		{"画素数は収まるが、極端に細長い", "/thumbnail", pngHeader(1, 20_000_000, 8, 2), 422, "too_many_pixels"},
		{"4 色の JPEG は上限が半分", "/thumbnail", flatProgressiveJPEG(5_001, 5_000, 4), 422, "too_many_pixels"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			w := post(h, tt.path, tt.body)
			if w.Code != tt.status {
				t.Fatalf("status = %d, want %d (%s)", w.Code, tt.status, w.Body)
			}
			if code := errorCode(t, w.Body.Bytes()); tt.code != "" && code != tt.code {
				t.Errorf("code = %q, want %q", code, tt.code)
			}
			assertImage(t, post(h, "/thumbnail", photo), "image/webp", 512, 384)
		})
	}
}

func TestProgressiveJPEG(t *testing.T) {
	for _, components := range []int{1, 3, 4} {
		w := post(newTestHandler(), "/thumbnail", flatProgressiveJPEG(1000, 500, components))
		assertImage(t, w, "image/webp", 512, 256)
	}
}

// 本文の長さがわからない（Content-Length がない）ときも、上限まで読んだら断る
func TestTooLargeWithoutContentLength(t *testing.T) {
	r := httptest.NewRequest(http.MethodPost, "/thumbnail", bytes.NewReader(make([]byte, maxBodyBytes+1)))
	r.ContentLength = -1
	w := httptest.NewRecorder()
	newTestHandler().ServeHTTP(w, r)
	if w.Code != http.StatusRequestEntityTooLarge {
		t.Errorf("status = %d", w.Code)
	}
}

func newTestServer() *server {
	return &server{logger: slog.New(slog.DiscardHandler), slots: make(chan struct{}, maxConcurrent)}
}

func TestBusy(t *testing.T) {
	s := newTestServer()
	s.slots <- struct{}{}
	w := post(s.handle("thumbnail", makeThumbnail), "/thumbnail", encodePNG(t, quadrants(8, 8, red, red, red, red)))
	if w.Code != http.StatusServiceUnavailable || errorCode(t, w.Body.Bytes()) != "busy" {
		t.Errorf("status = %d, body = %s", w.Code, w.Body)
	}
}

func TestPanicReleasesSlot(t *testing.T) {
	s := newTestServer()
	body := encodePNG(t, quadrants(8, 8, red, red, red, red))
	w := post(s.handle("panic", func(context.Context, *picture, int, *timings) (*result, error) {
		panic("壊れた画像")
	}), "/thumbnail", body)
	if w.Code != http.StatusUnprocessableEntity {
		t.Errorf("status = %d", w.Code)
	}
	assertImage(t, post(s.handle("thumbnail", makeThumbnail), "/thumbnail", body), "image/webp", 8, 8)
}

func TestDecodeStopsAtDeadline(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	_, _, err := decodeImage(ctx, encodeJPEG(t, quadrants(640, 480, red, green, blue, yellow)))
	if !errors.Is(err, errTimeout) {
		t.Errorf("err = %v, want %v", err, errTimeout)
	}
}

func TestHealth(t *testing.T) {
	w := httptest.NewRecorder()
	newTestHandler().ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	// 本文がないと、同じ接続で次に送った画像が切れる
	if w.Code != http.StatusOK || w.Body.Len() == 0 {
		t.Errorf("status = %d, body = %q", w.Code, w.Body)
	}
}

func FuzzThumbnail(f *testing.F) {
	img := quadrants(16, 16, red, green, blue, none)
	f.Add(encodePNG(f, img))
	f.Add(encodeJPEG(f, img))
	f.Add(flatProgressiveJPEG(16, 16, 3))
	h := newTestHandler()
	f.Fuzz(func(t *testing.T, body []byte) {
		if w := post(h, "/thumbnail", body); w.Code >= 500 {
			t.Errorf("status = %d, body = %s", w.Code, w.Body)
		}
	})
}
