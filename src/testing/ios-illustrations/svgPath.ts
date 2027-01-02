/** SVG の transform と同じ並びの行列（a, b, c, d, e, f） */
export type Matrix = readonly [number, number, number, number, number, number];

type Point = readonly [number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** outer の中に inner を置いたときの行列 */
export function multiply(outer: Matrix, inner: Matrix): Matrix {
  const [a, b, c, d, e, f] = outer;
  const [g, h, i, j, k, l] = inner;
  return [
    a * g + c * h,
    b * g + d * h,
    a * i + c * j,
    b * i + d * j,
    a * k + c * l + e,
    b * k + d * l + f,
  ];
}

/** 線の太さに掛かる倍率 */
export function scaleOf([a, b, c, d]: Matrix): number {
  return Math.sqrt(Math.abs(a * d - b * c));
}

function numbersIn(text: string): number[] {
  return (text.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(
    Number,
  );
}

/** `translate(…) scale(…) rotate(…)` を行列にする */
export function parseTransform(transform: string | null): Matrix {
  let matrix = IDENTITY;
  for (const [, name, args] of (transform ?? "").matchAll(
    /(\w+)\(([^)]*)\)/g,
  )) {
    const [x = 0, y, z] = numbersIn(args);
    if (name === "translate") {
      matrix = multiply(matrix, [1, 0, 0, 1, x, y ?? 0]);
    } else if (name === "scale") {
      matrix = multiply(matrix, [x, 0, 0, y ?? x, 0, 0]);
    } else if (name === "rotate") {
      const [cos, sin] = [
        Math.cos((x * Math.PI) / 180),
        Math.sin((x * Math.PI) / 180),
      ];
      const [cx, cy] = [y ?? 0, z ?? 0];
      matrix = multiply(matrix, [1, 0, 0, 1, cx, cy]);
      matrix = multiply(matrix, [cos, sin, -sin, cos, 0, 0]);
      matrix = multiply(matrix, [1, 0, 0, 1, -cx, -cy]);
    } else {
      throw new Error(`対応していない transform です: ${name}`);
    }
  }
  return matrix;
}

/** 楕円の弧を、90 度以下ずつの 3 次ベジェ曲線（制御点 2 つと終点）に分ける（SVG の仕様の F.6） */
function arcToCubics(
  [x1, y1]: Point,
  [x2, y2]: Point,
  radiusX: number,
  radiusY: number,
  rotation: number,
  largeArc: boolean,
  sweep: boolean,
): [Point, Point, Point][] {
  if (x1 === x2 && y1 === y2) {
    return [];
  }
  const [cos, sin] = [
    Math.cos((rotation * Math.PI) / 180),
    Math.sin((rotation * Math.PI) / 180),
  ];
  const [dx, dy] = [(x1 - x2) / 2, (y1 - y2) / 2];
  const [px, py] = [cos * dx + sin * dy, -sin * dx + cos * dy];
  // 半径が足りないときは、両端に届く大きさまで広げる
  const grow = Math.sqrt(
    Math.max(1, (px / radiusX) ** 2 + (py / radiusY) ** 2),
  );
  const [rx, ry] = [Math.abs(radiusX) * grow, Math.abs(radiusY) * grow];
  const denominator = (rx * py) ** 2 + (ry * px) ** 2;
  const factor =
    (largeArc === sweep ? -1 : 1) *
    Math.sqrt(Math.max(0, ((rx * ry) ** 2 - denominator) / denominator));
  const [qx, qy] = [(factor * rx * py) / ry, (-factor * ry * px) / rx];
  const center: Point = [
    cos * qx - sin * qy + (x1 + x2) / 2,
    sin * qx + cos * qy + (y1 + y2) / 2,
  ];
  const start = Math.atan2((py - qy) / ry, (px - qx) / rx);
  let sweepAngle = Math.atan2((-py - qy) / ry, (-px - qx) / rx) - start;
  if (sweep && sweepAngle < 0) {
    sweepAngle += 2 * Math.PI;
  } else if (!sweep && sweepAngle > 0) {
    sweepAngle -= 2 * Math.PI;
  }

  const count = Math.ceil(Math.abs(sweepAngle) / (Math.PI / 2) - 1e-9);
  const step = sweepAngle / count;
  const handle = (4 / 3) * Math.tan(step / 4);
  const toPoint = (x: number, y: number): Point => [
    cos * rx * x - sin * ry * y + center[0],
    sin * rx * x + cos * ry * y + center[1],
  ];
  return Array.from({ length: count }, (_, index) => {
    const from = start + step * index;
    const to = from + step;
    return [
      toPoint(
        Math.cos(from) - handle * Math.sin(from),
        Math.sin(from) + handle * Math.cos(from),
      ),
      toPoint(
        Math.cos(to) + handle * Math.sin(to),
        Math.sin(to) - handle * Math.cos(to),
      ),
      toPoint(Math.cos(to), Math.sin(to)),
    ];
  });
}

const ARGUMENT_COUNT: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  A: 7,
  Z: 0,
};

/**
 * SVG のパスを、行列を掛けた絶対座標の M・L・C・Z だけにそろえる。Swift の側で SVG の文法を
 * 読まなくてよいよう、命令と数を空白で区切る（例：`M 5 7 L 5 2 Z`）
 */
export function normalizePath(d: string, matrix: Matrix = IDENTITY): string {
  const output: string[] = [];
  const emit = (command: string, ...points: Point[]) => {
    const values = points.flatMap(([x, y]) => [
      matrix[0] * x + matrix[2] * y + matrix[4],
      matrix[1] * x + matrix[3] * y + matrix[5],
    ]);
    output.push(
      command,
      // -0 は 0 にする
      ...values.map((value) => String(Number(value.toFixed(3)) + 0)),
    );
  };

  let current: Point = [0, 0];
  let subpathStart: Point = [0, 0];
  // 直前の 3 次ベジェ曲線の 2 つ目の制御点。S はこれを折り返した点を 1 つ目の制御点にする
  let lastControl: Point | null = null;
  for (const [, letter, args] of d.matchAll(/([a-z])([^a-z]*)/gi)) {
    const command = letter.toUpperCase();
    const relative = letter !== command;
    const count = ARGUMENT_COUNT[command];
    if (count === undefined) {
      throw new Error(`対応していないパスの命令です: ${letter}`);
    }
    if (command === "Z") {
      emit("Z");
      current = subpathStart;
      lastControl = null;
      continue;
    }
    const values = numbersIn(args);
    if (values.length === 0 || values.length % count !== 0) {
      throw new Error(`パスの数の個数が合いません: ${letter}${args}`);
    }
    for (let index = 0; index < values.length; index += count) {
      const v = values.slice(index, index + count);
      const [ox, oy] = relative ? current : [0, 0];
      const at = (i: number): Point => [v[i] + ox, v[i + 1] + oy];
      let next: Point;
      let control: Point | null = null;
      if (command === "M") {
        next = at(0);
        // 続けて書いた座標は、線を引く命令になる
        emit(index === 0 ? "M" : "L", next);
        if (index === 0) {
          subpathStart = next;
        }
      } else if (command === "L") {
        next = at(0);
        emit("L", next);
      } else if (command === "H") {
        next = [v[0] + ox, current[1]];
        emit("L", next);
      } else if (command === "V") {
        next = [current[0], v[0] + oy];
        emit("L", next);
      } else if (command === "C") {
        control = at(2);
        next = at(4);
        emit("C", at(0), control, next);
      } else if (command === "S") {
        const first: Point = lastControl
          ? [2 * current[0] - lastControl[0], 2 * current[1] - lastControl[1]]
          : current;
        control = at(0);
        next = at(2);
        emit("C", first, control, next);
      } else if (command === "Q") {
        const middle = at(0);
        next = at(2);
        const toward = (point: Point): Point => [
          point[0] + (2 / 3) * (middle[0] - point[0]),
          point[1] + (2 / 3) * (middle[1] - point[1]),
        ];
        emit("C", toward(current), toward(next), next);
      } else {
        next = at(5);
        for (const cubic of arcToCubics(
          current,
          next,
          v[0],
          v[1],
          v[2],
          v[3] === 1,
          v[4] === 1,
        )) {
          emit("C", ...cubic);
        }
      }
      current = next;
      lastControl = control;
    }
  }
  return output.join(" ");
}

/** 楕円（円）を SVG のパスにする */
export function ellipsePath(cx: number, cy: number, rx: number, ry: number) {
  return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 1 ${cx + rx} ${cy}A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}Z`;
}

/** 角丸の四角を SVG のパスにする */
export function roundedRectPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const corner = `a${radius} ${radius} 0 0 1`;
  const [h, v] = [width - 2 * radius, height - 2 * radius];
  return [
    `M${x + radius} ${y}h${h}${corner} ${radius} ${radius}v${v}`,
    `${corner} ${-radius} ${radius}h${-h}${corner} ${-radius} ${-radius}`,
    `v${-v}${corner} ${radius} ${-radius}Z`,
  ].join("");
}
