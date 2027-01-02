// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  ellipsePath,
  multiply,
  normalizePath,
  parseTransform,
  roundedRectPath,
  scaleOf,
} from "./svgPath";

/** そろえたパスが通る点（制御点を除く） */
function endpoints(path: string): [number, number][] {
  return [...path.matchAll(/[MLC]([^MLCZ]+)/g)].map(([, args]) => {
    const values = args.trim().split(" ").map(Number);
    return [values.at(-2) as number, values.at(-1) as number];
  });
}

describe("normalizePath", () => {
  it("相対座標・省略した命令・H・V を、絶対座標の線にする", () => {
    expect(normalizePath("m1 2 3 4h1v-1H0V0z")).toBe(
      "M 1 2 L 4 6 L 5 6 L 5 5 L 0 5 L 0 0 Z",
    );
  });

  it("Z の後の相対座標は、閉じた形の始点から数える", () => {
    expect(normalizePath("M6.5 4.5v2l2-1Zm11 0v2")).toBe(
      "M 6.5 4.5 L 6.5 6.5 L 8.5 5.5 Z M 17.5 4.5 L 17.5 6.5",
    );
  });

  it("2 次のベジェ曲線を 3 次にする", () => {
    expect(normalizePath("M0 0Q3 3 6 0")).toBe("M 0 0 C 2 2 4 2 6 0");
  });

  it("S は、直前の曲線の制御点を折り返す", () => {
    expect(normalizePath("M0 0c0 1 1 2 2 2s2-1 2-2")).toBe(
      "M 0 0 C 0 1 1 2 2 2 C 3 2 4 1 4 0",
    );
    expect(normalizePath("M0 0s1 1 2 0")).toBe("M 0 0 C 0 0 1 1 2 0");
  });

  it("弧を 90 度ずつの曲線に分ける", () => {
    expect(endpoints(normalizePath("M-2 0A2 2 0 0 1 2 0"))).toEqual([
      [-2, 0],
      [0, -2],
      [2, 0],
    ]);
    expect(endpoints(normalizePath("M-2 0A2 2 0 0 0 2 0"))).toEqual([
      [-2, 0],
      [0, 2],
      [2, 0],
    ]);
  });

  it("大きいほうの弧を選ぶ", () => {
    expect(endpoints(normalizePath("M1 0A1 1 0 1 1 0-1"))).toEqual([
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]);
  });

  it("半径が足りない弧は、両端に届くまで広げる", () => {
    expect(endpoints(normalizePath("M0 0a1 1 0 0 1 4 0"))).toEqual([
      [0, 0],
      [2, -2],
      [4, 0],
    ]);
  });

  it("対応していない命令は失敗にする", () => {
    expect(() => normalizePath("M0 0T1 1")).toThrow("対応していない");
  });
});

describe("parseTransform", () => {
  it("書いた順に外側から掛ける", () => {
    const matrix = parseTransform("translate(10 5) scale(2)");

    expect(normalizePath("M1 1", matrix)).toBe("M 12 7");
    expect(scaleOf(matrix)).toBe(2);
    expect(scaleOf(multiply(matrix, matrix))).toBe(4);
  });

  it("中心を指定して回す", () => {
    expect(normalizePath("M12 5", parseTransform("rotate(90 12 8)"))).toBe(
      "M 15 8",
    );
  });
});

describe("図形", () => {
  it("楕円と角丸の四角をパスにする", () => {
    expect(endpoints(normalizePath(ellipsePath(5, 5, 2, 1)))).toEqual([
      [3, 5],
      [5, 4],
      [7, 5],
      [5, 6],
      [3, 5],
    ]);
    expect(endpoints(normalizePath(roundedRectPath(0, 0, 10, 6, 1)))).toEqual([
      [1, 0],
      [9, 0],
      [10, 1],
      [10, 5],
      [9, 6],
      [1, 6],
      [0, 5],
      [0, 1],
      [1, 0],
    ]);
  });
});
