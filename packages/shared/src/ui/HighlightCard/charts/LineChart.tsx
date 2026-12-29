import { Fragment } from "react";
import { AnchoredText } from "./AnchoredText";
import anchoredStyles from "./AnchoredText.module.css";
import chartStyles from "./chart.module.css";
import styles from "./LineChart.module.css";
import { smoothPath } from "./smoothPath";

type Line = LineChartProps["lines"][number];

export type LineChartProps = {
  /** 「カロリー」「体重」のように、2 本を縦に並べることもある */
  lines: {
    /** 線の名前。1 本だけのときは null */
    title: string | null;
    /** 古い順に並べて渡す */
    points: { date: string; value: number; valueText: string }[];
    startLabel: string | null;
    endLabel: string | null;
    /** 値の収まる範囲。線の後ろに帯で描く */
    band: { min: number; max: number } | null;
  }[];
};

/** 折れ線。点のあいだはなだらかにつなぐ。値の文字は、始めと終わりの点にだけ付ける */
export function LineChart({ lines }: LineChartProps) {
  return (
    <div className={styles.lines}>
      {lines.map((line) => (
        <div key={line.title}>
          {line.title ? (
            <p className={chartStyles.label}>{line.title}</p>
          ) : null}
          <LinePlot {...line} />
        </div>
      ))}
    </div>
  );
}

/** 線の両脇に空ける幅の割合。始めと終わりの点の真上に、値の文字を置けるようにする */
const SIDE_MARGIN = 0.12;
/** 変化が小さいときの、縦の範囲の下限（値に対する割合）。わずかな揺れを、大きな変化に見せないため */
const MIN_RANGE_RATIO = 0.05;

function LinePlot({ points, startLabel, endLabel, band }: Omit<Line, "title">) {
  const { toX, toY } = createScales(points, band);
  const ends = [
    { point: points.at(0), label: startLabel },
    // 点が 1 つだけなら、始めと終わりを重ねて描かない
    { point: points.length > 1 ? points.at(-1) : undefined, label: endLabel },
  ];
  return (
    <div className={styles.plot}>
      <div className={styles.layer} aria-hidden="true">
        {band ? (
          <span
            className={styles.band}
            style={{
              bottom: `${toY(band.min) * 100}%`,
              top: `${(1 - toY(band.max)) * 100}%`,
            }}
          />
        ) : null}
        {/* biome-ignore lint/a11y/noSvgWithoutTitle: 値の文字で読めるため、親の要素ごと読み上げの対象から外している */}
        <svg
          className={styles.line}
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
        >
          <path
            d={smoothPath(
              points.map(({ date, value }) => ({
                x: toX(date),
                y: 1 - toY(value),
              })),
            )}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      {ends.map(({ point, label }) =>
        point ? (
          <Fragment key={point.date}>
            {label ? (
              <div className={`${anchoredStyles.line} ${styles.label}`}>
                <AnchoredText position={toX(point.date)}>{label}</AnchoredText>
              </div>
            ) : null}
            <div className={styles.layer}>
              <span
                className={styles.end}
                style={{
                  left: `${toX(point.date) * 100}%`,
                  top: `${(1 - toY(point.value)) * 100}%`,
                }}
                aria-hidden="true"
              />
              <div
                className={`${anchoredStyles.line} ${styles.value}`}
                style={{ bottom: `${toY(point.value) * 100}%` }}
              >
                <AnchoredText
                  position={toX(point.date)}
                  className={`${chartStyles.value} ${styles.valueText}`}
                >
                  {point.valueText}
                </AnchoredText>
              </div>
            </div>
          </Fragment>
        ) : null,
      )}
    </div>
  );
}

/** 日付を横の位置（左が 0、右が 1）に、値を縦の位置（下が 0、上が 1）にする関数を作る */
function createScales(points: Line["points"], band: Line["band"]) {
  const times = points.map(({ date }) => Date.parse(date));
  const from = Math.min(...times);
  const duration = Math.max(...times) - from;

  const values = points.map(({ value }) => value);
  const min = Math.min(...values, band?.min ?? Number.POSITIVE_INFINITY);
  const max = Math.max(...values, band?.max ?? Number.NEGATIVE_INFINITY);
  // 幅を付けるときは、幅そのものが変化の小ささを表すため、広げない
  const range = band
    ? max - min
    : Math.max(max - min, Math.abs(max) * MIN_RANGE_RATIO);
  const bottom = (min + max - range) / 2;

  return {
    toX: (date: string) =>
      SIDE_MARGIN +
      (duration === 0 ? 0 : (Date.parse(date) - from) / duration) *
        (1 - SIDE_MARGIN * 2),
    toY: (value: number) => (range === 0 ? 0.5 : (value - bottom) / range),
  };
}
