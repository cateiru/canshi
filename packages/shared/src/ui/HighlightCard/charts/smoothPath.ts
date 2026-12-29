type Point = { x: number; y: number };

/**
 * 点をすべて通る、なだらかな曲線の `path` の `d` を作る。点は左から順に渡す。
 *
 * 隣り合う 2 点のあいだで、曲線がその 2 点の値の外にふくらまない（Steffen の単調な 3 次補間）。
 * ふくらむと、記録にない高い値や低い値があったように見えるため
 */
export function smoothPath(points: Point[]): string {
  const [start, ...rest] = points;
  if (!start) {
    return "";
  }
  const slopes = tangents(points);
  const curves = rest.map((to, index) => {
    const from = points[index];
    const third = (to.x - from.x) / 3;
    return `C${[
      [from.x + third, from.y + third * slopes[index]],
      [to.x - third, to.y - third * slopes[index + 1]],
      [to.x, to.y],
    ].join(" ")}`;
  });
  return `M${start.x},${start.y}${curves.join("")}`;
}

/** それぞれの点での、曲線の傾き */
function tangents(points: Point[]): number[] {
  const segments = points.slice(1).map((to, index) => {
    const from = points[index];
    const width = to.x - from.x;
    // 同じ日の点は縦に並び、傾きを求められない
    return { width, slope: width > 0 ? (to.y - from.y) / width : 0 };
  });
  if (segments.length < 2) {
    return points.map(() => segments[0]?.slope ?? 0);
  }
  const inner = segments.slice(1).map((after, index) => {
    const before = segments[index];
    const width = before.width + after.width;
    // 上がり下がりの変わる点（山・谷）と、平らな線につながる点は、水平に通す
    if (width === 0 || before.slope * after.slope <= 0) {
      return 0;
    }
    const average =
      (before.slope * after.width + after.slope * before.width) / width;
    return (
      Math.sign(average) *
      Math.min(
        Math.abs(average),
        Math.abs(before.slope) * 2,
        Math.abs(after.slope) * 2,
      )
    );
  });
  const endSlope = (segment: { slope: number }, neighbor: number) =>
    (segment.slope * 3 - neighbor) / 2;
  return [
    endSlope(segments[0], inner[0]),
    ...inner,
    endSlope(segments[segments.length - 1], inner[inner.length - 1]),
  ];
}
