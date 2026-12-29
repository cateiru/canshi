import { MemoIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/domain/cats/memorial";
import { GraphqlQueryFallback } from "@/presentation/graphql/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/presentation/graphql/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/presentation/graphql/client/useGraphqlQuery";
import { notFound } from "@/presentation/navigation/router";
import { PageTitle } from "@/presentation/shared/PageTitle";
import { RecordPageHeading } from "@/presentation/shared/RecordPageHeading";
import { MemoRecordForm } from "./MemoRecordForm";
import styles from "./MemoRecordsPage.module.css";
import {
  EditMemoRecordPageDocument,
  UpdateMemoRecordDocument,
} from "./memoRecords.generated";
import { saveMemoRecord } from "./saveMemoRecord";

/** メモの編集 */
export function EditMemoRecordPage({
  catId,
  memoRecordId,
}: {
  catId: string;
  memoRecordId: string;
}) {
  const query = useGraphqlQuery(
    EditMemoRecordPageDocument,
    { catId, id: memoRecordId },
    { forEditing: true },
  );
  const updateMemoRecord = useGraphqlMutation(UpdateMemoRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, memoRecord } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !memoRecord || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}のメモを編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "メモ", href: `/cats/${catId}/memo-records` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={MemoIcon}>
        {cat.name}のメモを編集する
      </RecordPageHeading>
      <MemoRecordForm
        catId={catId}
        householdLabels={cat.household.memoLabels}
        action={(_state, formData) =>
          saveMemoRecord(
            formData,
            async (input) =>
              (await updateMemoRecord({ catId, id: memoRecord.id, input }))
                .updateMemoRecord,
          )
        }
        memoRecord={memoRecord}
        submitLabel="更新する"
      />
    </main>
  );
}
