"use client";

import { useMemo } from "react";
import { useGraphqlQueryOnOpen } from "@/features/graphql/presentation/client/useGraphqlQueryOnOpen";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import {
  parseYm,
  toMonthDateRange,
  type YearMonth,
} from "@/features/shared/yearMonth";
import { buildMonthlyExpenseChart, getExpenseChartRange } from "./chart";
import { ExpenseChart } from "./ExpenseChart";
import { ExpenseChartDocument } from "./expenses.generated";
import type { ExpenseScope } from "./href";

type CatExpenseChartProps = {
  catId: string;
  scope: ExpenseScope;
  /** 表示している月。グラフはこの月までを描く */
  end: YearMonth;
};

/** 月ごとの支出のグラフ。開いたときに、選べる期間のうち一番長いものを読む */
export function CatExpenseChart({ catId, scope, end }: CatExpenseChartProps) {
  const range = getExpenseChartRange(end);
  const { data, variables, onOpen, fallback } = useGraphqlQueryOnOpen(
    ExpenseChartDocument,
    { catId, all: scope === "all", ...toMonthDateRange(range.from, range.to) },
  );
  // 月を変えて読み直しているあいだは、前に読んだ月までのグラフのままにする
  const endYm = variables.to.slice(0, 7);
  const months = useMemo(
    () =>
      buildMonthlyExpenseChart(
        ((data?.cat?.household ?? data?.cat)?.expenseMonths ?? []).map(
          ({ year, month, categories }) => ({
            year,
            month,
            categories: categories.map(({ category, amountYen }) => ({
              category: fromGraphqlEnum(category),
              amountYen,
            })),
          }),
        ),
        parseYm(endYm, { year: 1970, month: 1 }),
      ),
    [data, endYm],
  );

  return <ExpenseChart months={months} onOpen={onOpen} fallback={fallback} />;
}
