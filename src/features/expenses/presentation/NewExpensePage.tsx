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
  CreateExpenseDocument,
  NewExpensePageDocument,
  UpdateExpenseDocument,
} from "./expenses.generated";
import { saveExpense } from "./saveExpense";

/** 支出の記録の追加。表示中のねこの家の支出として記録する */
export function NewExpensePage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewExpensePageDocument, { catId });
  const createExpense = useGraphqlMutation(CreateExpenseDocument);
  // 記録は保存できて写真だけ失敗したとき、送り直しで二重に作らないために使う
  const updateExpense = useGraphqlMutation(UpdateExpenseDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat } = query.data;
  // メモリーへ移した猫のページからは追加できない（猫のページからも導線を出さない）
  if (!cat || isMemorialCat(cat)) {
    notFound();
  }
  const { household } = cat;

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の支出を記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "支出記録", href: `/cats/${catId}/expenses` },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={ExpenseIcon}>支出を記録する</RecordPageHeading>
      <ExpenseForm
        catId={catId}
        householdId={household.id}
        // メモリーへ移した猫は、関連する猫に新しく加えられない
        cats={household.cats.filter((entry) => !isMemorialCat(entry))}
        action={(_state, formData) =>
          saveExpense(
            formData,
            async (input) =>
              (
                await createExpense({
                  input: { householdId: household.id, ...input },
                })
              ).createExpense,
          )
        }
        updateAction={(id, _state, formData) =>
          saveExpense(
            formData,
            async (input) => (await updateExpense({ id, input })).updateExpense,
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
