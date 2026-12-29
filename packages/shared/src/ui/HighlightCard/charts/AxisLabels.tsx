import type { CSSProperties } from "react";
import { AnchoredText } from "./AnchoredText";
import anchoredStyles from "./AnchoredText.module.css";
import styles from "./AxisLabels.module.css";

type AxisLabelsProps = {
  start: string;
  end: string;
  /** 途中の位置に置く文字 */
  middle: { text: string; position: number } | null;
  /** 入りきらないときに残すほう */
  priority: "ends" | "middle";
  /** 両端の文字を、読み上げの対象から外す */
  hidesEnds?: boolean;
};

/** 重ならないように、文字のあいだに空ける幅（em） */
const GAP_EM = 0.6;

/** 文字のおおよその幅（em）。足りずに重なるより、早めに隠れるほうがよいため、半角は広めに数える */
function estimateWidthEm(text: string): number {
  return [...text].reduce(
    (width, character) => width + (/[ -~]/.test(character) ? 0.65 : 1),
    0,
  );
}

/** `room` が 0 以上なら広い幅のまま、負なら幅を 0 にして隠す */
const hideWithoutRoom = (room: string): CSSProperties => ({
  maxWidth: `calc(${room} * 1000)`,
  overflow: "hidden",
});

/**
 * 線の下の、両端と途中の文字。入りきらないときは、`priority` でないほうを隠す。
 * 図の幅と文字サイズの設定のどちらが変わっても、測らずに追従するよう、CSS の計算で隠す
 */
export function AxisLabels({
  start,
  end,
  middle,
  priority,
  hidesEnds = false,
}: AxisLabelsProps) {
  // 途中の文字を置いたときに、端の文字とのあいだに残る長さ。`distance` は端から途中の文字の中央まで
  const roomBeside = (label: string, distance: number) => {
    const needed =
      estimateWidthEm(label) + GAP_EM + estimateWidthEm(middle?.text ?? "") / 2;
    return `(${distance * 100}% - ${needed}em)`;
  };
  const roomAtStart = roomBeside(start, middle?.position ?? 1);
  const roomAtEnd = roomBeside(end, 1 - (middle?.position ?? 0));
  const yieldsToMiddle = middle !== null && priority === "middle";

  return (
    <p className={`${anchoredStyles.line} ${styles.labels}`}>
      <span
        className={styles.start}
        style={yieldsToMiddle ? hideWithoutRoom(roomAtStart) : undefined}
        aria-hidden={hidesEnds}
      >
        {start}
      </span>
      {middle ? (
        <AnchoredText
          position={middle.position}
          className={styles.middle}
          style={
            yieldsToMiddle
              ? undefined
              : hideWithoutRoom(`min(${roomAtStart}, ${roomAtEnd})`)
          }
        >
          {middle.text}
        </AnchoredText>
      ) : null}
      <span
        className={styles.end}
        style={yieldsToMiddle ? hideWithoutRoom(roomAtEnd) : undefined}
        aria-hidden={hidesEnds}
      >
        {end}
      </span>
    </p>
  );
}
