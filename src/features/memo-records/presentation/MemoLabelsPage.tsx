"use client";

import { MemoLabelIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb, RecordEmptyState } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import {
  toGraphqlFormErrors,
  useGraphqlMutation,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import {
  AddMemoLabelButton,
  DeleteMemoLabelButton,
  EditMemoLabelButton,
} from "./MemoLabelButtons";
import { MemoLabelChip } from "./MemoLabelChip";
import styles from "./MemoLabelsPage.module.css";
import {
  CreateMemoLabelDocument,
  DeleteMemoLabelDocument,
  MemoLabelsPageDocument,
  UpdateMemoLabelDocument,
} from "./memoLabels.generated";
import { saveMemoLabel } from "./saveMemoLabel";

/** 家のメモのラベルを管理する画面 */
export function MemoLabelsPage({ householdId }: { householdId: string }) {
  const query = useGraphqlQuery(MemoLabelsPageDocument, { householdId });
  const createMemoLabel = useGraphqlMutation(CreateMemoLabelDocument);
  const updateMemoLabel = useGraphqlMutation(UpdateMemoLabelDocument);
  const deleteMemoLabel = useGraphqlMutation(DeleteMemoLabelDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { household } = query.data;
  if (!household) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "家の設定", href: "/settings/households" },
          {
            label: household.name,
            href: `/settings/households/${household.id}`,
          },
          { label: "メモのラベル" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={MemoLabelIcon}>メモのラベル</RecordPageHeading>
        <AddMemoLabelButton
          action={(input) =>
            saveMemoLabel(
              input,
              async (values) =>
                (
                  await createMemoLabel({
                    input: { householdId: household.id, ...values },
                  })
                ).createMemoLabel,
            )
          }
        />
      </div>

      <p className={styles.note}>
        ラベルは、この家のすべてのねこのメモで使えます。メモに付いているラベルは削除できません。
      </p>

      {household.memoLabels.length === 0 ? (
        <RecordEmptyState icon={MemoLabelIcon}>
          まだラベルがありません。
        </RecordEmptyState>
      ) : (
        <Surface>
          <ul className={styles.labels} aria-label="メモのラベル">
            {household.memoLabels.map(({ id, name, memoCount }) => {
              const label = { id, name };
              return (
                <li key={id} className={styles.label}>
                  <div className={styles.labelInfo}>
                    <MemoLabelChip label={label} />
                    <span className={styles.count}>{memoCount}件のメモ</span>
                  </div>
                  <div className={styles.labelActions}>
                    <EditMemoLabelButton
                      label={label}
                      action={(input) =>
                        saveMemoLabel(
                          input,
                          async (values) =>
                            (await updateMemoLabel({ id, input: values }))
                              .updateMemoLabel,
                        )
                      }
                    />
                    <DeleteMemoLabelButton
                      label={label}
                      memoCount={memoCount}
                      action={async () => {
                        try {
                          await deleteMemoLabel({ id });
                          return {};
                        } catch (error) {
                          // 一覧を開いた後にメモに付けられて断られたときに、付いているメモの数を読み直す
                          void query.reload();
                          return {
                            error: toGraphqlFormErrors(error).formError,
                          };
                        }
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </Surface>
      )}
    </main>
  );
}
