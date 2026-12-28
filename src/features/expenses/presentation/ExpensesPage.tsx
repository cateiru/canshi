"use client";

import { ExpenseIcon } from "@canshi/shared/ui/RecordIcons";
import { useState } from "react";
import { TbPlus } from "react-icons/tb";
import {
  Breadcrumb,
  ButtonLink,
  FilterTabs,
  MonthNav,
  RecordEmptyState,
} from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import type { CursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { GraphqlPagination } from "@/features/graphql/presentation/client/GraphqlPagination";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlDelete } from "@/features/graphql/presentation/client/useGraphqlDelete";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { notFound } from "@/features/navigation/router";
import { getNaiveUtcNow, splitDateTimeUtc } from "@/features/shared/datetime";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import {
  formatYm,
  parseYm,
  shiftYm,
  toMonthDateRange,
} from "@/features/shared/yearMonth";
import { EXPENSE_CATEGORY_LABEL, formatYen } from "../domain/labels";
import { CatExpenseChart } from "./CatExpenseChart";
import { ExpenseList } from "./ExpenseList";
import styles from "./ExpensesPage.module.css";
import {
  DeleteExpenseDocument,
  ExpensesPageDocument,
} from "./expenses.generated";
import { buildExpensesHref, type ExpenseScope, isExpenseScope } from "./href";

type ExpensesPageProps = {
  catId: string;
  /** URL で指定した年月（`YYYY-MM`）。指定がないか正しくなければ今月 */
  ym: string | string[] | undefined;
  /** URL で指定した絞り込み */
  scope: string | string[] | undefined;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** 支出の記録の、月ごとの一覧 */
export function ExpensesPage({
  catId,
  ym: ymParam,
  scope: scopeParam,
  page,
}: ExpensesPageProps) {
  const [currentYm] = useState(() =>
    splitDateTimeUtc(getNaiveUtcNow()).date.slice(0, 7),
  );
  const yearMonth = parseYm(
    ymParam,
    parseYm(currentYm, { year: 1970, month: 1 }),
  );
  const ym = formatYm(yearMonth);
  const scope: ExpenseScope = isExpenseScope(scopeParam) ? scopeParam : "all";
  const query = useGraphqlQuery(ExpensesPageDocument, {
    catId,
    all: scope === "all",
    ...toMonthDateRange(yearMonth),
    ...page,
  });
  const deleteExpense = useGraphqlDelete(DeleteExpenseDocument, query.reload);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat } = query.data;
  if (!cat) {
    notFound();
  }
  // 別の月・絞り込みを読んでいるあいだは、前に読んだ月の合計と一覧を、その月のものとして出す
  const shown = query.variables;
  const { year, month } = parseYm(shown.from.slice(0, 7), yearMonth);
  // 絞り込みによって、家かねこのどちらかだけを読んでいる
  const { expenses, expenseMonths } = cat.household ?? cat;
  const records = expenses?.edges.map(({ node }) => node) ?? [];
  const [summary] = expenseMonths ?? [];
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  const scopeTabs: { scope: ExpenseScope; label: string }[] = [
    { scope: "all", label: "すべての支出" },
    { scope: "cat", label: `${cat.name}のみ` },
  ];

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <PageTitle>{`${cat.name}の支出記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "支出記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={ExpenseIcon}>支出記録</RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/expenses/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            記録する
          </ButtonLink>
        )}
      </div>

      <MonthNav
        year={yearMonth.year}
        month={yearMonth.month}
        prevHref={buildExpensesHref(catId, {
          ym: formatYm(shiftYm(yearMonth, -1)),
          scope,
        })}
        nextHref={buildExpensesHref(catId, {
          ym: formatYm(shiftYm(yearMonth, 1)),
          scope,
        })}
      />

      <FilterTabs
        aria-label="支出の絞り込み"
        selectedKey={scope}
        items={scopeTabs.map((tab) => ({
          key: tab.scope,
          href: buildExpensesHref(catId, { ym, scope: tab.scope }),
          label: tab.label,
        }))}
      />

      <CatExpenseChart catId={catId} scope={scope} end={yearMonth} />

      <Surface title={`${year}年${month}月の合計`}>
        <p className={styles.summaryScope}>
          {shown.all ? "すべての支出" : `${cat.name}に関連する支出`}・
          {summary?.count ?? 0}件
        </p>
        <p className={styles.total}>{formatYen(summary?.amountYen ?? 0)}</p>
        {summary ? (
          <dl className={styles.categoryTotals}>
            {summary.categories.map(({ category, amountYen }) => (
              <div key={category}>
                <dt>{EXPENSE_CATEGORY_LABEL[fromGraphqlEnum(category)]}</dt>
                <dd>{formatYen(amountYen)}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Surface>

      {summary ? (
        <ExpenseList
          catId={catId}
          expenses={records}
          onDelete={deleteExpense}
          readOnly={readOnly}
        />
      ) : (
        <RecordEmptyState
          icon={ExpenseIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/expenses/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          {year}年{month}月の
          {shown.all ? "" : `${cat.name}に関連する`}
          支出記録がありません。
        </RecordEmptyState>
      )}

      {expenses ? (
        <GraphqlPagination
          // 読んである一覧の位置から作るため、別の月を読んでいるあいだは、表示中の月のページへ送る
          basePath={buildExpensesHref(catId, {
            ym: shown.from.slice(0, 7),
            scope: shown.all ? "all" : "cat",
          })}
          page={page}
          count={records.length}
          pageInfo={expenses.pageInfo}
          isPrevious={query.isPrevious}
        />
      ) : null}
    </main>
  );
}
