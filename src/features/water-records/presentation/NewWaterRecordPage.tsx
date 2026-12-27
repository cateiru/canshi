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
  CreateWaterRecordDocument,
  NewWaterRecordPageDocument,
} from "./waterRecords.generated";

/** 飲水の記録の追加 */
export function NewWaterRecordPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewWaterRecordPageDocument, { catId });
  const createWaterRecord = useGraphqlMutation(CreateWaterRecordDocument);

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
      <PageTitle>{`${cat.name}の水を記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "水の記録", href: `/cats/${catId}/water-records` },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={WaterIcon}>
        {cat.name}の水を記録する
      </RecordPageHeading>
      <WaterRecordForm
        action={(_state, formData) =>
          saveWaterRecord(catId, formData, (input) =>
            createWaterRecord({ catId, input }),
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
