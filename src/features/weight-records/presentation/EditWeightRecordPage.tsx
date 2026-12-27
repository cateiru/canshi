"use client";

import { WeightIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { saveWeightRecord } from "./saveWeightRecord";
import { WeightRecordForm } from "./WeightRecordForm";
import styles from "./WeightRecordsPage.module.css";
import {
  EditWeightRecordPageDocument,
  UpdateWeightRecordDocument,
} from "./weightRecords.generated";

/** 体重記録の編集 */
export function EditWeightRecordPage({
  catId,
  weightRecordId,
}: {
  catId: string;
  weightRecordId: string;
}) {
  const query = useGraphqlQuery(
    EditWeightRecordPageDocument,
    { catId, id: weightRecordId },
    { forEditing: true },
  );
  const updateWeightRecord = useGraphqlMutation(UpdateWeightRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, weightRecord } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !weightRecord || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の体重記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "体重記録", href: `/cats/${catId}/weight-records` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={WeightIcon}>
        {cat.name}の体重記録を編集する
      </RecordPageHeading>
      <WeightRecordForm
        action={(_state, formData) =>
          saveWeightRecord(catId, formData, (input) =>
            updateWeightRecord({ catId, id: weightRecord.id, input }),
          )
        }
        weightRecord={weightRecord}
        submitLabel="更新する"
      />
    </main>
  );
}
