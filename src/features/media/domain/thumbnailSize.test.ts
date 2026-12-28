import { describe, expect, it } from "vitest";
import { fitWithinEdge } from "./thumbnailSize";

describe("fitWithinEdge", () => {
  it.each([
    ["横長", [1024, 768], [512, 384]],
    ["縦長", [300, 900], [171, 512]],
    ["上限より小さければそのまま", [400, 300], [400, 300]],
    ["上限ちょうどならそのまま", [512, 512], [512, 512]],
    ["細長くても 1px は残す", [10_000, 1], [512, 1]],
  ])("%s", (_, [width, height], [expectedWidth, expectedHeight]) => {
    expect(fitWithinEdge(width, height, 512)).toEqual({
      width: expectedWidth,
      height: expectedHeight,
    });
  });
});
