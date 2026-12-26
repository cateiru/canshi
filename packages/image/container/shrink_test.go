package main

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"testing"

	"golang.org/x/image/draw"
)

func ycbcr(src image.Image, ratio image.YCbCrSubsampleRatio) *image.YCbCr {
	b := src.Bounds()
	dst := image.NewYCbCr(b, ratio)
	for y := range b.Dy() {
		for x := range b.Dx() {
			c := color.YCbCrModel.Convert(src.At(x, y)).(color.YCbCr)
			dst.Y[dst.YOffset(x, y)] = c.Y
			dst.Cb[dst.COffset(x, y)] = c.Cb
			dst.Cr[dst.COffset(x, y)] = c.Cr
		}
	}
	return dst
}

// 先に縮めても、色の位置がずれない。割り切れない大きさでも、面の外を読まない
func TestShrinkYCbCr(t *testing.T) {
	want := [4]color.RGBA{red, green, blue, yellow}
	for _, ratio := range []image.YCbCrSubsampleRatio{
		image.YCbCrSubsampleRatio444, image.YCbCrSubsampleRatio422, image.YCbCrSubsampleRatio420,
		image.YCbCrSubsampleRatio440, image.YCbCrSubsampleRatio411, image.YCbCrSubsampleRatio410,
	} {
		for _, size := range []image.Point{{120, 90}, {121, 91}, {127, 95}} {
			for _, factor := range []int{2, 3, 4, 7} {
				src := ycbcr(quadrants(size.X, size.Y, red, green, blue, yellow), ratio)
				got := shrinkYCbCr(src, factor)
				if got.Rect.Max != (image.Pt(size.X/factor, size.Y/factor)) {
					t.Errorf("%v %v 1/%d: 寸法 = %v", ratio, size, factor, got.Rect)
				}
				assertQuadrants(t, got, want)
			}
		}
	}
}

// 先に縮めたものと、一度に縮めたものの見た目がほとんど変わらない
func TestShrinkFirstKeepsQuality(t *testing.T) {
	const width, height = 2400, 1800
	photo := image.NewRGBA(image.Rect(0, 0, width, height))
	for y := range height {
		for x := range width {
			photo.SetRGBA(x, y, color.RGBA{uint8(x / 10), uint8(y / 8), uint8((x + y) / 17 % 256), 255})
		}
	}
	src, err := jpeg.Decode(bytes.NewReader(encodeJPEG(t, photo)))
	if err != nil {
		t.Fatal(err)
	}
	first := shrinkFirst(src, 256)
	if first.Bounds().Dx() != width/3 {
		t.Fatalf("先に縮めた幅 = %d", first.Bounds().Dx())
	}
	got := resize(first, first.Bounds(), 256, 192)
	want := image.NewRGBA(got.Bounds())
	draw.CatmullRom.Scale(want, want.Bounds(), src, src.Bounds(), draw.Src, nil)

	var diff int
	for i := range got.Pix {
		diff += int(max(got.Pix[i], want.Pix[i]) - min(got.Pix[i], want.Pix[i]))
	}
	if mean := float64(diff) / float64(len(got.Pix)); mean > 1 {
		t.Errorf("色の差の平均 = %.2f", mean)
	}
}

func TestShrinkFirstSkipsSmallImages(t *testing.T) {
	src := image.NewYCbCr(image.Rect(0, 0, 2000, 1500), image.YCbCrSubsampleRatio420)
	if got := shrinkFirst(src, 512); got != image.Image(src) {
		t.Error("仕上がりの 4 倍に満たない画像まで縮めています")
	}
}
