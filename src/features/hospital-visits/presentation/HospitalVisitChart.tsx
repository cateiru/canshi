"use client";

import { lazy, type ReactNode, Suspense } from "react";
import { Collapsible } from "@/components/ui";
import { CALENDAR_COLORS } from "../domain/labels";
import type { CalendarDateRange, HospitalVisitCalendarDatum } from "./chart";
import styles from "./HospitalVisitChart.module.css";

const HospitalVisitChartCanvas = lazy(
  () => import("./HospitalVisitChartCanvas"),
);

type HospitalVisitChartProps = {
  /**
   * `range` の期間の、日ごとの通院回数。Nivo の Calendar は色の濃淡の基準（最大値）を渡した全体から計算するため、
   * 期間の外の日は含めない
   */
  data: HospitalVisitCalendarDatum[];
  range: CalendarDateRange;
  /** カレンダーを開いたときに呼ぶ */
  onOpen?: () => void;
  /** 記録を読んでいるあいだと、読めなかったときに、カレンダーの代わりに出すもの */
  fallback?: ReactNode;
};

/** 通院日カレンダーの見た目。猫の記録を読むのは `CatHospitalVisitChart` */
export function HospitalVisitChart({
  data,
  range,
  onOpen,
  fallback,
}: HospitalVisitChartProps) {
  return (
    <Collapsible
      title="通院日カレンダー"
      defaultExpanded={false}
      storageKey="canshi:hospital-visit-calendar-expanded"
      reserveExpandedSpace
      onOpen={onOpen}
    >
      <section
        className={styles.canvas}
        aria-label="通院日カレンダーグラフ"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: 横スクロールするカレンダーをキーボードでも操作できるようにする
        tabIndex={0}
      >
        {fallback ? (
          <div className={styles.placeholder}>{fallback}</div>
        ) : (
          <Suspense
            fallback={<div className={styles.placeholder} aria-hidden="true" />}
          >
            <HospitalVisitChartCanvas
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
