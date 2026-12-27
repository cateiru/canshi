"use client";

import { lazy, type ReactNode, Suspense, useMemo, useState } from "react";
import { Collapsible, SegmentedControl } from "@/components/ui";
import {
  buildPoopChartWindow,
  POOP_CHART_PERIOD_LABEL,
  type PoopChartPeriod,
  type PoopChartPoint,
} from "./chart";
import styles from "./PoopRecordChart.module.css";

const PoopRecordChartCanvas = lazy(() => import("./PoopRecordChartCanvas"));

const PERIOD_ORDER: PoopChartPeriod[] = ["1w", "3m", "6m"];

type PoopRecordChartProps = {
  points: PoopChartPoint[];
  now: string;
  /** グラフを開いたときに呼ぶ */
  onOpen?: () => void;
  /** 記録を読んでいるあいだと、読めなかったときに、グラフの代わりに出すもの */
  fallback?: ReactNode;
};

/** うんちの時間帯のグラフの見た目。猫の記録を読むのは `CatPoopRecordChart` */
export function PoopRecordChart({
  points,
  now,
  onOpen,
  fallback,
}: PoopRecordChartProps) {
  const [period, setPeriod] = useState<PoopChartPeriod>("1w");

  const chartWindow = useMemo(
    () => buildPoopChartWindow(points, period, new Date(now)),
    [points, period, now],
  );

  return (
    <Collapsible
      title="うんちの時間帯"
      defaultExpanded={false}
      storageKey="canshi:poop-chart-expanded"
      reserveExpandedSpace
      onOpen={onOpen}
    >
      <div className={styles.header}>
        <SegmentedControl
          size="sm"
          options={PERIOD_ORDER}
          labels={POOP_CHART_PERIOD_LABEL}
          value={period}
          onChange={setPeriod}
          aria-label="表示期間"
        />
      </div>

      {fallback ? (
        <div className={styles.placeholder}>{fallback}</div>
      ) : chartWindow.points.length === 0 ? (
        <div className={styles.emptyPeriod}>この期間の記録はありません。</div>
      ) : (
        <div className={styles.canvas}>
          <Suspense
            fallback={<div className={styles.placeholder} aria-hidden="true" />}
          >
            <PoopRecordChartCanvas
              period={period}
              points={chartWindow.points}
              dayStartIsos={chartWindow.dayStartIsos}
              gridIndexes={chartWindow.gridIndexes}
              tickIndexes={chartWindow.tickIndexes}
            />
          </Suspense>
        </div>
      )}
    </Collapsible>
  );
}
