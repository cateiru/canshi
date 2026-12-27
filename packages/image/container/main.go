// canshi-image のコンテナで動く、画像処理の HTTP サーバー。
//
// 画像を受け取り、縮小した画像と寸法を返すだけで、D1・R2 には触らない。呼び出すのは同じ Worker の
// Durable Object だけで、外からは直接呼べない（packages/image/README.md）。
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

const (
	defaultAddr = ":8080"

	// 止めるように言われてから、処理中の画像を待つ時間。1 枚の処理の期限（processTimeout）より長くする
	shutdownTimeout = processTimeout + 5*time.Second
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(logger); err != nil {
		logger.Error("サーバーが失敗しました", "error", err)
		os.Exit(1)
	}
}

func run(logger *slog.Logger) error {
	addr := defaultAddr
	if port := os.Getenv("PORT"); port != "" {
		addr = ":" + port
	}
	server := &http.Server{
		Addr:              addr,
		Handler:           newHandler(logger),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       processTimeout,
	}

	// コンテナの停止・イメージの入れ替えでは SIGTERM が届く
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, os.Interrupt)
	defer stop()

	failed := make(chan error, 1)
	go func() { failed <- server.ListenAndServe() }()
	logger.Info("サーバーを始めました", "addr", addr)

	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}

	// 新しいリクエストを受けるのをやめ、処理中の画像が終わるのを待つ
	shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		return err
	}
	if err := <-failed; !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	logger.Info("サーバーを終わりました")
	return nil
}
