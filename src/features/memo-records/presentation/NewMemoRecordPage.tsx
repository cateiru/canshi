"use client";

import { MemoIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { MemoRecordForm } from "./MemoRecordForm";
import styles from "./MemoRecordsPage.module.css";
import {
  CreateMemoRecordDocument,
  NewMemoRecordPageDocument,
  UpdateMemoRecordDocument,
} from "./memoRecords.generated";
import { saveMemoRecord } from "./saveMemoRecord";

/** メモの追加 */
export function NewMemoRecordPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewMemoRecordPageDocument, { catId });
  const createMemoRecord = useGraphqlMutation(CreateMemoRecordDocument);
  // 記録は保存できて写真だけ失敗したとき、送り直しで二重に作らないために使う
  const updateMemoRecord = useGraphqlMutation(UpdateMemoRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat } = query.data;
  // メモリーへ移した猫には追加できない（猫のページからも導線を出さない）
  if (!cat || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}のメモを記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "メモ", href: `/cats/${catId}/memo-records` },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={MemoIcon}>
        {cat.name}のメモを記録する
      </RecordPageHeading>
      <MemoRecordForm
        catId={catId}
        householdLabels={cat.household.memoLabels}
        action={(_state, formData) =>
          saveMemoRecord(
            formData,
            async (input) =>
              (await createMemoRecord({ catId, input })).createMemoRecord,
          )
        }
        updateAction={(id, _state, formData) =>
          saveMemoRecord(
            formData,
            async (input) =>
              (await updateMemoRecord({ catId, id, input })).updateMemoRecord,
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
