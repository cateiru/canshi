import { describe, expect, it } from "vitest";
import { smoothPath } from "./smoothPath";

/** 3 次ベジェ曲線の、始まりから終わりまでの高さを細かく求める */
function heights(path: string): number[][] {
  const [start, ...curves] = path
    .slice(1)
    .split("C")
    .map((part) => part.split(/[ ,]/).map(Number));
  let from = start[1];
  return curves.map(([, y1, , y2, , to]) => {
    const curve = Array.from({ length: 51 }, (_, index) => {
      const t = index / 50;
      return (
        (1 - t) ** 3 * from +
        3 * (1 - t) ** 2 * t * y1 +
        3 * (1 - t) * t ** 2 * y2 +
        t ** 3 * to
      );
    });
    from = to;
    return curve;
  });
}

describe("smoothPath", () => {
  it.each([
    ["急に上がった後に平らになる", [0, 0.04, 1], [0, 1, 0.97]],
    ["上がり下がりをくり返す", [0, 0.3, 0.5, 0.6, 1], [0.2, 1, 0, 0.9, 0.1]],
    ["同じ値が続く", [0, 0.2, 0.6, 1], [0.5, 0.5, 1, 1]],
    ["同じ日の点がある", [0, 0.5, 0.5, 1], [0, 0.4, 0.8, 1]],
  ])("%s とき、隣り合う 2 点の値の外にふくらまない", (_name, xs, ys) => {
    const segments = heights(smoothPath(xs.map((x, i) => ({ x, y: ys[i] }))));

    expect(segments).toHaveLength(xs.length - 1);
    segments.forEach((segment, index) => {
      const [low, high] = [ys[index], ys[index + 1]].sort((a, b) => a - b);
      expect(segment[0]).toBeCloseTo(ys[index]);
      expect(segment.at(-1)).toBeCloseTo(ys[index + 1]);
      expect(Math.min(...segment)).toBeGreaterThanOrEqual(low - 1e-9);
      expect(Math.max(...segment)).toBeLessThanOrEqual(high + 1e-9);
    });
  });

  it("途中の点を、折れずに通る", () => {
    const path = smoothPath([
      { x: 0, y: 0 },
      { x: 0.5, y: 0.2 },
      { x: 1, y: 1 },
    ]);
    const [, first, second] = path
      .split("C")
      .map((part) => part.split(/[ ,]/).map(Number));

    // 点の手前と先で、制御点への傾きが同じ
    const before = (0.2 - first[3]) / (0.5 - first[2]);
    const after = (second[1] - 0.2) / (second[0] - 0.5);
    expect(before).toBeCloseTo(after);
    expect(before).toBeGreaterThan(0);
  });

  it("点が 2 つなら直線、1 つなら位置だけ、なければ空にする", () => {
    expect(
      heights(
        smoothPath([
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ]),
      )[0][25],
    ).toBeCloseTo(0.5);
    expect(smoothPath([{ x: 0.1, y: 0.5 }])).toBe("M0.1,0.5");
    expect(smoothPath([])).toBe("");
  });
});
