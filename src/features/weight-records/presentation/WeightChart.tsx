"use client";

import { lazy, type ReactNode, Suspense, useMemo, useState } from "react";
import { Collapsible, SegmentedControl } from "@/components/ui";
import {
  filterByPeriod,
  WEIGHT_CHART_PERIOD_LABEL,
  type WeightChartPeriod,
  type WeightChartPoint,
} from "./chart";
import styles from "./WeightChart.module.css";

const WeightChartCanvas = lazy(() => import("./WeightChartCanvas"));

const PERIOD_ORDER: WeightChartPeriod[] = ["1m", "3m", "all"];

type WeightChartProps = {
  points: WeightChartPoint[];
  now: string;
  /** グラフを開いたときに呼ぶ */
  onOpen?: () => void;
  /** 記録を読んでいるあいだと、読めなかったときに、グラフの代わりに出すもの */
  fallback?: ReactNode;
};

/** 体重の推移のグラフの見た目。猫の記録を読むのは `CatWeightChart` */
export function WeightChart({
  points,
  now,
  onOpen,
  fallback,
}: WeightChartProps) {
  const [period, setPeriod] = useState<WeightChartPeriod>("3m");

  const filtered = useMemo(
    () => filterByPeriod(points, period, new Date(now)),
    [points, period, now],
  );

  return (
    <Collapsible
      title="体重の推移"
      defaultExpanded={false}
      storageKey="canshi:weight-chart-expanded"
      reserveExpandedSpace
      onOpen={onOpen}
    >
      <div className={styles.header}>
        <SegmentedControl
          size="sm"
          options={PERIOD_ORDER}
          labels={WEIGHT_CHART_PERIOD_LABEL}
          value={period}
          onChange={setPeriod}
          aria-label="表示期間"
        />
      </div>

      {fallback ? (
        <div className={styles.placeholder}>{fallback}</div>
      ) : filtered.length === 0 ? (
        <div className={styles.emptyPeriod}>この期間の記録はありません。</div>
      ) : (
        <div className={styles.canvas}>
          <Suspense
            fallback={<div className={styles.placeholder} aria-hidden="true" />}
          >
            <WeightChartCanvas points={filtered} allPoints={points} />
          </Suspense>
        </div>
      )}
    </Collapsible>
  );
}
