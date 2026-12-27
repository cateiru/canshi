"use client";

import { WaterIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { saveWaterRecord } from "./saveWaterRecord";
import { WaterRecordForm } from "./WaterRecordForm";
import styles from "./WaterRecordsPage.module.css";
import {
  EditWaterRecordPageDocument,
  UpdateWaterRecordDocument,
} from "./waterRecords.generated";

/** 飲水の記録の編集 */
export function EditWaterRecordPage({
  catId,
  waterRecordId,
}: {
  catId: string;
  waterRecordId: string;
}) {
  const query = useGraphqlQuery(
    EditWaterRecordPageDocument,
    { catId, id: waterRecordId },
    { forEditing: true },
  );
  const updateWaterRecord = useGraphqlMutation(UpdateWaterRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, waterRecord } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !waterRecord || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の水の記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "水の記録", href: `/cats/${catId}/water-records` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={WaterIcon}>
        {cat.name}の水の記録を編集する
      </RecordPageHeading>
      <WaterRecordForm
        action={(_state, formData) =>
          saveWaterRecord(catId, formData, (input) =>
            updateWaterRecord({ catId, id: waterRecord.id, input }),
          )
        }
        waterRecord={waterRecord}
        submitLabel="更新する"
      />
    </main>
  );
}
