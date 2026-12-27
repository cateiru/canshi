package main

import (
	"encoding/binary"
	"io"
)

const (
	iccMarker = "ICC_PROFILE\x00"

	// maxICCChunk は、JPEG の 1 つの区画（65,535 バイトまで。長さの 2 バイトを含む）に入る、ICC プロファイルの大きさ
	maxICCChunk = 65_535 - 2 - len(iccMarker) - 2

	// maxICCChunks は、区画の番号を 1 バイトで書くための上限
	maxICCChunks = 255
)

// iccWriter は、標準のエンコーダーが書く JPEG の先頭（SOI の直後）に、ICC プロファイルを差し込む。
// 標準のエンコーダーには ICC プロファイルを渡せず、ないと sRGB とみなされて、iPhone の写真の色が薄くなるため
type iccWriter struct {
	w    io.Writer
	icc  []byte
	head []byte
	done bool
}

func (w *iccWriter) Write(p []byte) (int, error) {
	if w.done {
		return w.w.Write(p)
	}
	const soi = 2
	w.head = append(w.head, p...)
	if len(w.head) < soi {
		return len(p), nil
	}
	w.done = true
	out := append(w.head[:soi:soi], iccSegments(w.icc)...)
	if _, err := w.w.Write(append(out, w.head[soi:]...)); err != nil {
		return 0, err
	}
	return len(p), nil
}

// iccSegments は、ICC プロファイルを JPEG の APP2 の区画に分ける。区画に入りきらないものは付けない
func iccSegments(icc []byte) []byte {
	count := (len(icc) + maxICCChunk - 1) / maxICCChunk
	if count > maxICCChunks {
		return nil
	}
	var out []byte
	for i := range count {
		chunk := icc[i*maxICCChunk : min((i+1)*maxICCChunk, len(icc))]
		out = append(out, 0xff, 0xe2)
		out = binary.BigEndian.AppendUint16(out, uint16(2+len(iccMarker)+2+len(chunk)))
		out = append(out, iccMarker...)
		out = append(out, byte(i+1), byte(count))
		out = append(out, chunk...)
	}
	return out
}
