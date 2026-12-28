"use client";

import { ExpenseIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { ExpenseForm } from "./ExpenseForm";
import styles from "./ExpensesPage.module.css";
import {
  EditExpensePageDocument,
  UpdateExpenseDocument,
} from "./expenses.generated";
import { saveExpense } from "./saveExpense";

/** 支出の記録の編集。表示中のねこの家の支出だけを編集できる */
export function EditExpensePage({
  catId,
  expenseId,
}: {
  catId: string;
  expenseId: string;
}) {
  const query = useGraphqlQuery(
    EditExpensePageDocument,
    { catId, id: expenseId },
    { forEditing: true },
  );
  const updateExpense = useGraphqlMutation(UpdateExpenseDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, expense } = query.data;
  // メモリーへ移した猫のページからは変えられない（一覧からも導線を出さない）
  if (
    !cat ||
    !expense ||
    isMemorialCat(cat) ||
    expense.household.id !== cat.household.id
  ) {
    notFound();
  }
  const relatedCatIds = new Set(expense.cats.map(({ id }) => id));

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の支出記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "支出記録", href: `/cats/${catId}/expenses` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={ExpenseIcon}>
        支出記録を編集する
      </RecordPageHeading>
      <ExpenseForm
        catId={catId}
        householdId={cat.household.id}
        // メモリーへ移した猫は、すでに関連する猫に含まれているときだけ残す
        cats={cat.household.cats.filter(
          (entry) => !isMemorialCat(entry) || relatedCatIds.has(entry.id),
        )}
        action={(_state, formData) =>
          saveExpense(
            formData,
            async (input) =>
              (await updateExpense({ id: expense.id, input })).updateExpense,
          )
        }
        expense={expense}
        submitLabel="更新する"
      />
    </main>
  );
}
