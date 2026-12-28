"use client";

import { lazy, type ReactNode, Suspense } from "react";
import { Collapsible } from "@/components/ui";
import styles from "./CleaningRecordChart.module.css";
import {
  CALENDAR_COLORS,
  type CalendarDateRange,
  type CleaningRecordCalendarDatum,
} from "./recordChart";

const CleaningRecordChartCanvas = lazy(
  () => import("./CleaningRecordChartCanvas"),
);

type CleaningRecordChartProps = {
  /** 期間内の、日ごとの実施回数 */
  data: CleaningRecordCalendarDatum[];
  range: CalendarDateRange;
  /** カレンダーを開いたときに呼ぶ */
  onOpen?: () => void;
  /** 記録を読んでいるあいだと、読めなかったときに、カレンダーの代わりに出すもの */
  fallback?: ReactNode;
};

/** 実施日カレンダーの見た目。掃除対象の記録を読むのは `CatCleaningRecordChart` */
export function CleaningRecordChart({
  data,
  range,
  onOpen,
  fallback,
}: CleaningRecordChartProps) {
  return (
    <Collapsible
      title="実施日カレンダー"
      defaultExpanded={false}
      storageKey="canshi:cleaning-calendar-expanded"
      reserveExpandedSpace
      onOpen={onOpen}
    >
      <section
        className={styles.canvas}
        aria-label="実施日カレンダーグラフ"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: 横スクロールするカレンダーをキーボードでも操作できるようにする
        tabIndex={0}
      >
        {fallback ? (
          <div className={styles.placeholder}>{fallback}</div>
        ) : (
          <Suspense
            fallback={<div className={styles.placeholder} aria-hidden="true" />}
          >
            <CleaningRecordChartCanvas
              data={data}
              from={range.from}
              to={range.to}
            />
          </Suspense>
        )}
      </section>

      <div className={styles.legend}>
        少ない
        <span className={styles.legendSwatches} aria-hidden="true">
          {CALENDAR_COLORS.map((color) => (
            <span
              key={color}
              className={styles.legendSwatch}
              style={{ backgroundColor: color }}
            />
          ))}
        </span>
        多い
      </div>
    </Collapsible>
  );
}
