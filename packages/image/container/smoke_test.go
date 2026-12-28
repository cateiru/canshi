package main

import (
	"bytes"
	"fmt"
	"image"
	"io"
	"net/http"
	"os"
	"testing"
	"time"

	"github.com/gen2brain/h265/heic"
	"github.com/gen2brain/webp"
)

// TestContainer は、動いているコンテナに、上限いっぱいの画像と断るべき画像を続けて送り、最後まで落ちないことを
// 確かめる。メモリを basic と同じ 1GiB に絞ったコンテナの URL を IMAGE_SERVER_URL に入れて実行する（README.md）
func TestContainer(t *testing.T) {
	base := os.Getenv("IMAGE_SERVER_URL")
	if base == "" {
		t.Skip("IMAGE_SERVER_URL がありません")
	}
	waitForServer(t, base)

	flat := image.NewYCbCr(image.Rect(0, 0, 8_000, 6_000), image.YCbCrSubsampleRatio420)
	var webpBody bytes.Buffer
	if err := webp.Encode(&webpBody, flat, webp.Options{Quality: 50, Method: 0}); err != nil {
		t.Fatal(err)
	}
	photo := encodeJPEG(t, flat)
	// iPhone の縦向きの写真と同じく、タイルに分け、90 度回して表示する決まりを付ける
	heicPhoto := rotateHEIC(t, encodeHEIC(t, flat, heic.EncodeOptions{Tile: 512}), 3)
	deep := image.NewYCbCr(image.Rect(0, 0, 5_000, 5_000), image.YCbCrSubsampleRatio420)
	deepHEIC := rotateHEIC(t, encodeHEIC(t, deep, heic.EncodeOptions{Tile: 512, BitDepth: 10}), 3)

	for _, tt := range []struct {
		name   string
		body   []byte
		status int
	}{
		{"4,800 万画素の JPEG", photo, 200},
		{"色を間引かない 5,000 万画素のプログレッシブ JPEG", flatProgressiveJPEG(10_000, 5_000, 3), 200},
		{"4 色の 2,500 万画素のプログレッシブ JPEG", flatProgressiveJPEG(5_000, 5_000, 4), 200},
		{"16 ビットの 5,000 万画素の PNG", flatDeepPNG(t, 5_000, 10_000), 200},
		{"4,800 万画素の WebP", webpBody.Bytes(), 200},
		{"4,800 万画素の HEIC", heicPhoto, 200},
		{"1 色 10 ビットの 2,500 万画素の HEIC", deepHEIC, 200},
		{"長さが上限いっぱいの細長い PNG", flatDeepPNG(t, 760, maxEdge), 200},
		{"幅が 1px の細長い PNG", flatDeepPNG(t, 1, maxEdge), 200},
		{"極端に細長い PNG", pngHeader(1, 20_000_000, 8, 2), 422},
		{"寸法が極端に大きい PNG", pngHeader(60_000, 60_000, 16, 6), 422},
		{"途中で切れた JPEG", photo[:len(photo)/2], 422},
		{"大きすぎるファイル", make([]byte, maxBodyBytes+1), 413},
		{"画像でない", []byte("not an image"), 415},
	} {
		paths := []string{"/thumbnail?orientation=6", "/square?orientation=6"}
		if isHEIC(tt.body) {
			paths = append(paths, "/jpeg")
		}
		for _, path := range paths {
			t.Run(tt.name+path, func(t *testing.T) {
				started := time.Now()
				res, err := http.Post(base+path, "application/octet-stream", bytes.NewReader(tt.body))
				if err != nil {
					t.Fatalf("コンテナが応答しません: %v", err)
				}
				defer res.Body.Close()
				if _, err := io.Copy(io.Discard, res.Body); err != nil {
					t.Fatal(err)
				}
				if res.StatusCode != tt.status {
					t.Errorf("status = %d, want %d", res.StatusCode, tt.status)
				}
				t.Logf("%s（%s）", time.Since(started).Round(time.Millisecond), res.Header.Get("Server-Timing"))
			})
		}
	}
	waitForServer(t, base)
}

func waitForServer(t *testing.T, base string) {
	t.Helper()
	var err error
	for range 50 {
		var res *http.Response
		if res, err = http.Get(base + "/healthz"); err == nil {
			res.Body.Close()
			if res.StatusCode == http.StatusOK {
				return
			}
			err = fmt.Errorf("status = %d", res.StatusCode)
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatalf("コンテナが動いていません: %v", err)
}
