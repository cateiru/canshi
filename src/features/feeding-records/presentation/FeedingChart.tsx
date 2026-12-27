"use client";

import {
  CalorieIcon,
  FeedingIcon,
  WaterIcon,
} from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import {
  type ComponentType,
  lazy,
  type ReactNode,
  Suspense,
  useMemo,
  useState,
} from "react";
import type { IconBaseProps } from "react-icons";
import { Collapsible, SegmentedControl } from "@/components/ui";
import {
  availableFeedingChartMetrics,
  FEEDING_CHART_METRIC_LABEL,
  FEEDING_CHART_PERIOD_LABEL,
  type FeedingChartMetric,
  type FeedingChartPeriod,
  type FeedingChartPoint,
  filterByMetric,
  filterByPeriod,
} from "./chart";
import styles from "./FeedingChart.module.css";

const FeedingChartCanvas = lazy(() => import("./FeedingChartCanvas"));

const PERIOD_ORDER: FeedingChartPeriod[] = ["1m", "3m", "all"];

const METRIC_ICON: Record<FeedingChartMetric, ComponentType<IconBaseProps>> = {
  intake: FeedingIcon,
  intakeMl: WaterIcon,
  kcal: CalorieIcon,
};

type FeedingChartProps = {
  points: FeedingChartPoint[];
  now: string;
  /** グラフを開いたときに呼ぶ */
  onOpen?: () => void;
  /** 記録を読んでいるあいだと、読めなかったときに、グラフの代わりに出すもの */
  fallback?: ReactNode;
};

/** ごはんの推移のグラフの見た目。猫の記録を読むのは `CatFeedingChart` */
export function FeedingChart({
  points,
  now,
  onOpen,
  fallback,
}: FeedingChartProps) {
  const [period, setPeriod] = useState<FeedingChartPeriod>("3m");
  // 食べた量とカロリーはほぼ同じ形のグラフになるため、並べずに切り替えて 1 つだけ表示する。
  // 飲んだ量（ml の商品）は、ml の商品を記録したときだけ選べる
  const metrics = useMemo(() => availableFeedingChartMetrics(points), [points]);
  const [selectedMetric, setMetric] = useState<FeedingChartMetric>("intake");
  // 選べない値（g の商品を記録していないときの食べた量など）が選ばれていたら、先頭の値を表示する
  const metric = metrics.includes(selectedMetric) ? selectedMetric : metrics[0];

  // 食べた量・飲んだ量は、その単位の商品を記録した日の点だけを描く
  const metricPoints = useMemo(
    () => filterByMetric(points, metric),
    [points, metric],
  );
  const filtered = useMemo(
    () => filterByPeriod(metricPoints, period, new Date(now)),
    [metricPoints, period, now],
  );

  return (
    <Collapsible
      title="ごはんの推移"
      defaultExpanded={false}
      storageKey="canshi:feeding-chart-expanded"
      reserveExpandedSpace
      onOpen={onOpen}
    >
      <div className={styles.header}>
        <SegmentedControl
          size="sm"
          options={metrics}
          labels={FEEDING_CHART_METRIC_LABEL}
          value={metric}
          onChange={setMetric}
          aria-label="グラフの種類"
        />
        <SegmentedControl
          size="sm"
          options={PERIOD_ORDER}
          labels={FEEDING_CHART_PERIOD_LABEL}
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
        <>
          <h3 className={styles.chartLabel}>
            <ScaledIcon
              icon={METRIC_ICON[metric]}
              aria-hidden="true"
              size={16}
            />
            {FEEDING_CHART_METRIC_LABEL[metric]}（推定）
          </h3>
          <div className={styles.canvas}>
            <Suspense
              fallback={
                <div className={styles.placeholder} aria-hidden="true" />
              }
            >
              <FeedingChartCanvas
                points={filtered}
                allPoints={metricPoints}
                metric={metric}
              />
            </Suspense>
          </div>
        </>
      )}
    </Collapsible>
  );
}
