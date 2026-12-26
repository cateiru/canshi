package main

import "image"

// shrinkFirst は、仕上げの縮小の前に、大きい画像を整数分の 1 に縮める。仕上げの縮小（CatmullRom）は元の画素の数だけ
// 時間がかかり、1,200 万画素の写真では処理の 7 割を占めるため。縮めた後も仕上がりの 2 倍より大きく残し、画質を保つ。
// 色の表し方が YCbCr の画像（JPEG と、透明な部分のない WebP）だけを縮め、ほかはそのまま返す
func shrinkFirst(src image.Image, targetEdge int) image.Image {
	img, ok := src.(*image.YCbCr)
	if !ok || img.Rect.Min != (image.Point{}) {
		return src
	}
	factor := min(img.Rect.Dx(), img.Rect.Dy()) / (targetEdge * 2)
	if factor < 2 {
		return src
	}
	return shrinkYCbCr(img, factor)
}

// shrinkYCbCr は、factor × factor の画素を平均して 1 つにする。割り切れない右端・下端（factor 未満）は捨てる
func shrinkYCbCr(src *image.YCbCr, factor int) *image.YCbCr {
	width, height := src.Rect.Dx(), src.Rect.Dy()
	dst := image.NewYCbCr(image.Rect(0, 0, width/factor, height/factor), src.SubsampleRatio)
	averagePlane(
		plane{dst.Y, dst.YStride, dst.Rect.Dx(), dst.Rect.Dy()},
		plane{src.Y, src.YStride, width, height}, factor)

	srcWidth, srcHeight := chromaSize(src)
	dstWidth, dstHeight := chromaSize(dst)
	averagePlane(
		plane{dst.Cb, dst.CStride, dstWidth, dstHeight},
		plane{src.Cb, src.CStride, srcWidth, srcHeight}, factor)
	averagePlane(
		plane{dst.Cr, dst.CStride, dstWidth, dstHeight},
		plane{src.Cr, src.CStride, srcWidth, srcHeight}, factor)
	return dst
}

// chromaSize は、色（Cb・Cr）の面の大きさ
func chromaSize(img *image.YCbCr) (int, int) {
	last := img.COffset(img.Rect.Max.X-1, img.Rect.Max.Y-1) - img.COffset(img.Rect.Min.X, img.Rect.Min.Y)
	return last%img.CStride + 1, last/img.CStride + 1
}

type plane struct {
	pix           []uint8
	stride        int
	width, height int
}

func averagePlane(dst, src plane, factor int) {
	sums := make([]uint32, dst.width)
	for y := range dst.height {
		clear(sums)
		// 端の色の画素は、元の面からはみ出すことがある。はみ出した分は数えない
		top, bottom := y*factor, min((y+1)*factor, src.height)
		for sy := top; sy < bottom; sy++ {
			row := src.pix[sy*src.stride:][:src.width]
			for x := range sums {
				var sum uint32
				for _, v := range row[x*factor : min((x+1)*factor, src.width)] {
					sum += uint32(v)
				}
				sums[x] += sum
			}
		}
		out := dst.pix[y*dst.stride:][:dst.width]
		for x, sum := range sums {
			count := uint32((bottom - top) * (min((x+1)*factor, src.width) - x*factor))
			out[x] = uint8((sum + count/2) / count)
		}
	}
}
