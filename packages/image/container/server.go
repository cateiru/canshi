package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"io"
	"log/slog"
	"net/http"
	"runtime"
	"strconv"
	"strings"
	"time"

	"github.com/gen2brain/webp"
)

const (
	// maxBodyBytes は受け取るファイルの大きさの上限。メインアプリの上限（既定で 10MB、環境変数で変えられる）より大きくする
	maxBodyBytes = 20 << 20

	// processTimeout は 1 枚の処理の期限。本文を受け取る時間も含む。
	// Durable Object の期限（packages/image/src/imageContainer.ts の REQUEST_TIMEOUT_MS）はこれより長くする
	processTimeout = 30 * time.Second

	// maxConcurrent は同時に処理する数。大きい画像は 1 枚で 1GiB 近くを使うため、1 枚ずつ処理する
	maxConcurrent = 1

	// thumbnailMaxEdge はサムネイルの長辺（px）
	thumbnailMaxEdge = 512
	thumbnailQuality = 80

	// squareMaxEdge は共通のごはん商品の画像の一辺（px）。管理画面の IMAGE_MAX_EDGE
	// （packages/admin/src/catalog/image.ts）と揃える
	squareMaxEdge = 800
	squareQuality = 85

	// jpegQuality は、元の画像の代わりに保存する JPEG の品質。元の画像は残らないため、ほかより高くする
	jpegQuality = 90
)

// result は処理した画像
type result struct {
	body          []byte
	contentType   string
	width, height int
}

// operation は、デコードした画像から返す画像を作る
type operation func(ctx context.Context, src *picture, orientation int, t *timings) (*result, error)

type server struct {
	logger *slog.Logger
	// slots は同時に処理する数を数える
	slots chan struct{}
}

func newHandler(logger *slog.Logger) http.Handler {
	s := &server{logger: logger, slots: make(chan struct{}, maxConcurrent)}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		// 本文のない応答（204 など）を返さない。workerd が使い回す接続では、次のリクエストが切れる
		// （https://github.com/cloudflare/workerd/issues/7597）
		_, _ = io.WriteString(w, "ok\n")
	})
	mux.HandleFunc("POST /thumbnail", s.handle("thumbnail", makeThumbnail))
	mux.HandleFunc("POST /square", s.handle("square", makeSquare))
	mux.HandleFunc("POST /jpeg", s.handle("jpeg", makeJPEG))
	return mux
}

func (s *server) handle(name string, op operation) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		started := time.Now()
		var t timings
		info := &requestInfo{}
		res, err := s.process(w, r, op, info, &t)

		attrs := []any{
			"op", name, "format", info.format, "bytes", info.bytes,
			"width", info.width, "height", info.height, "ms", time.Since(started).Milliseconds(),
		}
		if err != nil {
			var apiErr *apiError
			if !errors.As(err, &apiErr) {
				apiErr = errFailed
			}
			level := slog.LevelWarn
			if apiErr.status >= http.StatusInternalServerError && apiErr != errBusy {
				level = slog.LevelError
			}
			s.logger.Log(r.Context(), level, "画像を処理できませんでした", append(attrs, "code", apiErr.code)...)
			writeError(w, apiErr)
			return
		}
		s.logger.Info("画像を処理しました", append(attrs, "timings", t.header())...)
		header := w.Header()
		header.Set("Content-Type", res.contentType)
		header.Set("Content-Length", strconv.Itoa(len(res.body)))
		header.Set("X-Image-Width", strconv.Itoa(res.width))
		header.Set("X-Image-Height", strconv.Itoa(res.height))
		header.Set("Server-Timing", t.header())
		_, _ = w.Write(res.body)
	}
}

// requestInfo はログに残す、画像の大きさと形式。中身や利用者がわかるものは入れない
type requestInfo struct {
	format        string
	bytes         int
	width, height int
}

func (s *server) process(
	w http.ResponseWriter, r *http.Request, op operation, info *requestInfo, t *timings,
) (res *result, err error) {
	orientation, err := parseOrientation(r.URL.Query().Get("orientation"))
	if err != nil {
		return nil, err
	}
	if r.ContentLength > maxBodyBytes {
		return nil, errTooLarge
	}
	// 本文を受け取る前に枠を取り、待っているリクエストの画像でメモリを使わないようにする
	select {
	case s.slots <- struct{}{}:
		defer func() { <-s.slots }()
	default:
		return nil, errBusy
	}
	// 前の画像のメモリを、次の画像を読む前に回収する。自動の回収は、大きいメモリを一度に取るときに間に合わず、
	// 上限いっぱいの画像が続くと 1GiB を超えてコンテナごと止まる
	runtime.GC()
	// 壊れた画像でデコーダーが panic しても、サーバーは止めない
	defer func() {
		if p := recover(); p != nil {
			s.logger.Error("画像の処理で panic しました", "panic", fmt.Sprint(p))
			res, err = nil, errInvalidImage
		}
	}()

	ctx, cancel := context.WithTimeout(r.Context(), processTimeout)
	defer cancel()

	received := time.Now()
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBodyBytes))
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return nil, errTooLarge
		}
		// 途中で切れた。画像が壊れているとは限らないため、やり直せるエラーにする
		return nil, errFailed
	}
	t.add("receive", received)
	info.bytes = len(data)

	decoding := time.Now()
	src, f, err := decodeImage(ctx, data)
	info.format = f.name
	if err != nil {
		return nil, err
	}
	t.add("decode", decoding)
	info.width, info.height = src.img.Bounds().Dx(), src.img.Bounds().Dy()

	res, err = op(ctx, src, orientation, t)
	if err != nil {
		return nil, err
	}
	if ctx.Err() != nil {
		return nil, errTimeout
	}
	return res, nil
}

// parseOrientation は EXIF の Orientation を読む。省略したときは 1（そのままの向き）
func parseOrientation(value string) (int, error) {
	if value == "" {
		return 1, nil
	}
	orientation, err := strconv.Atoi(value)
	if err != nil || orientation < 1 || orientation > 8 {
		return 0, errBadRequest
	}
	return orientation, nil
}

// makeThumbnail は、長辺 thumbnailMaxEdge px 以下の WebP を作る
func makeThumbnail(ctx context.Context, pic *picture, orientation int, t *timings) (*result, error) {
	bounds := pic.img.Bounds()
	width, height := fitWithin(bounds.Dx(), bounds.Dy(), thumbnailMaxEdge)
	resizing := time.Now()
	src := shrinkFirst(pic.img, thumbnailMaxEdge)
	img := orient(resize(src, src.Bounds(), width, height), orientation)
	t.add("resize", resizing)
	if ctx.Err() != nil {
		return nil, errTimeout
	}
	return encode(img, "image/webp", t, func(w io.Writer) error {
		return webp.Encode(w, img, webp.Options{Quality: thumbnailQuality, Method: webp.DefaultMethod})
	})
}

// makeSquare は、中央を正方形に切り抜いた、一辺 squareMaxEdge px 以下の JPEG を作る
func makeSquare(ctx context.Context, pic *picture, orientation int, t *timings) (*result, error) {
	size := min(pic.img.Bounds().Dx(), pic.img.Bounds().Dy(), squareMaxEdge)
	resizing := time.Now()
	src := shrinkFirst(pic.img, squareMaxEdge)
	img := flattenOnWhite(orient(resize(src, centerSquare(src.Bounds()), size, size), orientation))
	t.add("resize", resizing)
	if ctx.Err() != nil {
		return nil, errTimeout
	}
	return encode(img, "image/jpeg", t, func(w io.Writer) error {
		return jpeg.Encode(w, img, &jpeg.Options{Quality: squareQuality})
	})
}

// makeJPEG は、HEIC を、大きさを変えずに JPEG にする。ブラウザで表示できない HEIC の写真を、保存する前に変換するために使う。
// 撮影した場所などの情報は、画素だけを書き出すため残らない。色の決まり（iPhone の写真では Display P3）は引き継ぐ。
// 向きは読むときに直してあるため、orientation は使わない。
//
// ほかの形式は変換しなくても表示できる。元の大きさのまま扱うとメモリも余計に使うため、受け付けない
func makeJPEG(_ context.Context, pic *picture, _ int, t *timings) (*result, error) {
	if !pic.heic {
		return nil, errUnsupportedFormat
	}
	img, ok := pic.img.(*image.RGBA)
	if !ok {
		img = flattenOnWhite(pic.img)
	}
	return encode(img, "image/jpeg", t, func(w io.Writer) error {
		return jpeg.Encode(&iccWriter{w: w, icc: pic.icc}, img, &jpeg.Options{Quality: jpegQuality})
	})
}

func encode(img image.Image, contentType string, t *timings, write func(io.Writer) error) (*result, error) {
	encoding := time.Now()
	var body bytes.Buffer
	if err := write(&body); err != nil {
		return nil, errFailed
	}
	t.add("encode", encoding)
	return &result{
		body:        body.Bytes(),
		contentType: contentType,
		width:       img.Bounds().Dx(),
		height:      img.Bounds().Dy(),
	}, nil
}

// timings は、段階ごとにかかった時間。応答の Server-Timing ヘッダーに入れ、本番で測るときに使う
type timings struct{ entries []string }

func (t *timings) add(name string, started time.Time) {
	ms := float64(time.Since(started).Microseconds()) / 1000
	t.entries = append(t.entries, fmt.Sprintf("%s;dur=%.1f", name, ms))
}

func (t *timings) header() string { return strings.Join(t.entries, ", ") }
