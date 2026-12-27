"use client";

import { BroomIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { CleaningRecordForm } from "./CleaningRecordForm";
import styles from "./CleaningRecordsPage.module.css";
import {
  EditCleaningRecordPageDocument,
  UpdateCleaningRecordDocument,
} from "./cleaningRecords.generated";
import { cleaningRecordsPath, saveCleaningRecord } from "./saveCleaningRecord";

/** 掃除の実施記録の編集 */
export function EditCleaningRecordPage({
  catId,
  targetId,
  recordId,
}: {
  catId: string;
  targetId: string;
  recordId: string;
}) {
  const query = useGraphqlQuery(
    EditCleaningRecordPageDocument,
    { catId, targetId, id: recordId },
    { forEditing: true },
  );
  const updateCleaningRecord = useGraphqlMutation(UpdateCleaningRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, cleaningTarget, cleaningRecord } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (
    !cat ||
    !cleaningTarget ||
    cleaningRecord?.cleaningTargetId !== targetId ||
    isMemorialCat(cat)
  ) {
    notFound();
  }
  const basePath = cleaningRecordsPath(catId, targetId);

  return (
    <main className={styles.main}>
      <PageTitle>{`${cleaningTarget.name}の記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "掃除記録", href: `/cats/${catId}/cleaning` },
          {
            label: cleaningTarget.name,
            href: basePath,
          },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={BroomIcon}>
        {cleaningTarget.name}の記録を編集する
      </RecordPageHeading>
      <CleaningRecordForm
        action={(_state, formData) =>
          saveCleaningRecord(basePath, formData, (input) =>
            updateCleaningRecord({ catId, id: cleaningRecord.id, input }),
          )
        }
        cleaningRecord={cleaningRecord}
        submitLabel="更新する"
      />
    </main>
  );
}
