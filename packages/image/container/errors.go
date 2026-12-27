package main

import (
	"encoding/json"
	"net/http"
)

// apiError は呼び出し側に返すエラー。呼び出し側（メインアプリ）は、応答のステータスでやり直すかを決める。
//
//   - 4xx：その画像は何度送っても処理できない
//   - 503：今は処理できない。後でやり直す
//   - それ以外の 5xx：処理に失敗した。やり直す回数を限る
//
// code は決まった文字だけにし、画像の中身や利用者の情報を入れない。
type apiError struct {
	status int
	code   string
}

func (e *apiError) Error() string { return e.code }

var (
	errBadRequest        = &apiError{http.StatusBadRequest, "bad_request"}
	errTooLarge          = &apiError{http.StatusRequestEntityTooLarge, "too_large"}
	errUnsupportedFormat = &apiError{http.StatusUnsupportedMediaType, "unsupported_format"}
	errInvalidImage      = &apiError{http.StatusUnprocessableEntity, "invalid_image"}
	errTooManyPixels     = &apiError{http.StatusUnprocessableEntity, "too_many_pixels"}
	errFailed            = &apiError{http.StatusInternalServerError, "failed"}
	errBusy              = &apiError{http.StatusServiceUnavailable, "busy"}
	errTimeout           = &apiError{http.StatusGatewayTimeout, "timeout"}
)

func writeError(w http.ResponseWriter, err *apiError) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(err.status)
	// 送る途中で切れたときは、伝える相手がいないため何もしない
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]string{"code": err.code},
	})
}
