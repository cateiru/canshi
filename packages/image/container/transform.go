package main

import (
	"image"
	"image/color"
	"math"

	"golang.org/x/image/draw"
)

// fitWithin は、縦横比を保ったまま長辺を maxEdge に収めた寸法を返す。小さい画像は拡大しない
func fitWithin(width, height, maxEdge int) (int, int) {
	longest := max(width, height)
	if longest <= maxEdge {
		return width, height
	}
	scale := float64(maxEdge) / float64(longest)
	return max(1, int(math.Round(float64(width)*scale))),
		max(1, int(math.Round(float64(height)*scale)))
}

// centerSquare は、画像の中央の正方形を返す
func centerSquare(bounds image.Rectangle) image.Rectangle {
	side := min(bounds.Dx(), bounds.Dy())
	left := bounds.Min.X + (bounds.Dx()-side)/2
	top := bounds.Min.Y + (bounds.Dy()-side)/2
	return image.Rect(left, top, left+side, top+side)
}

// resize は、src の area の部分を width × height にする
func resize(src image.Image, area image.Rectangle, width, height int) *image.RGBA {
	dst := image.NewRGBA(image.Rect(0, 0, width, height))
	if area.Dx() == width && area.Dy() == height {
		draw.Draw(dst, dst.Bounds(), src, area.Min, draw.Src)
		return dst
	}
	draw.CatmullRom.Scale(dst, dst.Bounds(), src, area, draw.Src, nil)
	return dst
}

// orient は、EXIF の Orientation（1〜8）の画素を、正しい向きに直す。縮小した後の小さい画像に使う
func orient(src *image.RGBA, orientation int) *image.RGBA {
	if orientation == 1 {
		return src
	}
	width, height := src.Bounds().Dx(), src.Bounds().Dy()
	size := image.Rect(0, 0, width, height)
	if orientation >= 5 {
		// 5〜8 は縦と横が入れ替わる
		size = image.Rect(0, 0, height, width)
	}
	dst := image.NewRGBA(size)
	for y := range height {
		for x := range width {
			var dx, dy int
			switch orientation {
			case 2: // 左右に反転
				dx, dy = width-1-x, y
			case 3: // 180 度
				dx, dy = width-1-x, height-1-y
			case 4: // 上下に反転
				dx, dy = x, height-1-y
			case 5: // 左上と右下を結ぶ線で反転
				dx, dy = y, x
			case 6: // 時計回りに 90 度
				dx, dy = height-1-y, x
			case 7: // 右上と左下を結ぶ線で反転
				dx, dy = height-1-y, width-1-x
			case 8: // 反時計回りに 90 度
				dx, dy = y, width-1-x
			}
			dst.SetRGBA(dx, dy, src.RGBAAt(x, y))
		}
	}
	return dst
}

// flattenOnWhite は、透明な部分を白で塗る。JPEG は透明を持てず、そのままでは黒くなる
func flattenOnWhite(src image.Image) *image.RGBA {
	dst := image.NewRGBA(src.Bounds())
	draw.Draw(dst, dst.Bounds(), image.NewUniform(color.White), image.Point{}, draw.Src)
	draw.Draw(dst, dst.Bounds(), src, src.Bounds().Min, draw.Over)
	return dst
}
