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
  CreateCleaningRecordDocument,
  NewCleaningRecordPageDocument,
} from "./cleaningRecords.generated";
import { cleaningRecordsPath, saveCleaningRecord } from "./saveCleaningRecord";

/** 掃除の実施記録の追加 */
export function NewCleaningRecordPage({
  catId,
  targetId,
}: {
  catId: string;
  targetId: string;
}) {
  const query = useGraphqlQuery(NewCleaningRecordPageDocument, {
    catId,
    targetId,
  });
  const createCleaningRecord = useGraphqlMutation(CreateCleaningRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, cleaningTarget } = query.data;
  // メモリーへ移した猫・無効な掃除対象には追加できない（一覧からも導線を出さない）
  if (!cat || !cleaningTarget?.isActive || isMemorialCat(cat)) {
    notFound();
  }
  const basePath = cleaningRecordsPath(catId, targetId);

  return (
    <main className={styles.main}>
      <PageTitle>{`${cleaningTarget.name}を記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "掃除記録", href: `/cats/${catId}/cleaning` },
          {
            label: cleaningTarget.name,
            href: basePath,
          },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={BroomIcon}>
        {cleaningTarget.name}を記録する
      </RecordPageHeading>
      <CleaningRecordForm
        action={(_state, formData) =>
          saveCleaningRecord(basePath, formData, (input) =>
            createCleaningRecord({
              catId,
              input: { cleaningTargetId: targetId, ...input },
            }),
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
