"use client";

import { lazy, type ReactNode, Suspense, useMemo, useState } from "react";
import { Collapsible, SegmentedControl } from "@/components/ui";
import { EXPENSE_CATEGORIES } from "@/db/schema";
import {
  EXPENSE_CATEGORY_COLOR,
  EXPENSE_CATEGORY_LABEL,
} from "../domain/labels";
import {
  EXPENSE_CHART_PERIOD_LABEL,
  type ExpenseChartMonth,
  type ExpenseChartPeriod,
  formatChartYearMonth,
  sliceByPeriod,
} from "./chart";
import styles from "./ExpenseChart.module.css";

const ExpenseChartCanvas = lazy(() => import("./ExpenseChartCanvas"));

const PERIOD_ORDER: ExpenseChartPeriod[] = ["6m", "12m", "year"];

type ExpenseChartProps = {
  /** 古い順に並んだ月ごとの支出（表示期間の最大分） */
  months: ExpenseChartMonth[];
  /** グラフを開いたときに呼ぶ */
  onOpen?: () => void;
  /** 支出を読んでいるあいだと、読めなかったときに、グラフの代わりに出すもの */
  fallback?: ReactNode;
};

/** 月ごとの支出のグラフの見た目。支出を読むのは `CatExpenseChart` */
export function ExpenseChart({ months, onOpen, fallback }: ExpenseChartProps) {
  const [period, setPeriod] = useState<ExpenseChartPeriod>("6m");

  const visibleMonths = useMemo(
    () => sliceByPeriod(months, period),
    [months, period],
  );
  const first = visibleMonths.at(0);
  const last = visibleMonths.at(-1);
  const hasExpenses = visibleMonths.some((month) => month.total > 0);

  return (
    <Collapsible
      title="月ごとの支出グラフ"
      defaultExpanded={false}
      storageKey="canshi:expense-chart-expanded"
      reserveExpandedSpace
      onOpen={onOpen}
    >
      <div className={styles.header}>
        {first && last ? (
          <p className={styles.range}>
            {formatChartYearMonth(first)}〜{formatChartYearMonth(last)}
          </p>
        ) : null}
        <SegmentedControl
          size="sm"
          options={PERIOD_ORDER}
          labels={EXPENSE_CHART_PERIOD_LABEL}
          value={period}
          onChange={setPeriod}
          aria-label="表示期間"
        />
      </div>

      {fallback ? (
        <div className={styles.placeholder}>{fallback}</div>
      ) : hasExpenses ? (
        <>
          <div className={styles.canvas}>
            <Suspense
              fallback={
                <div className={styles.placeholder} aria-hidden="true" />
              }
            >
              <ExpenseChartCanvas months={visibleMonths} />
            </Suspense>
          </div>
          <ul className={styles.legend} aria-label="カテゴリの凡例">
            {EXPENSE_CATEGORIES.map((category) => (
              <li key={category} className={styles.legendItem}>
                <span
                  className={styles.legendSwatch}
                  style={{
                    backgroundColor: EXPENSE_CATEGORY_COLOR[category],
                  }}
                  aria-hidden="true"
                />
                {EXPENSE_CATEGORY_LABEL[category]}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className={styles.emptyPeriod}>この期間の支出はありません。</div>
      )}
    </Collapsible>
  );
}
