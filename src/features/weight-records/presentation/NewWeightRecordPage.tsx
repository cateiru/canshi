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
  CreateWeightRecordDocument,
  NewWeightRecordPageDocument,
} from "./weightRecords.generated";

/** 体重記録の追加 */
export function NewWeightRecordPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewWeightRecordPageDocument, { catId });
  const createWeightRecord = useGraphqlMutation(CreateWeightRecordDocument);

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
      <PageTitle>{`${cat.name}の体重を記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "体重記録", href: `/cats/${catId}/weight-records` },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={WeightIcon}>
        {cat.name}の体重を記録する
      </RecordPageHeading>
      <WeightRecordForm
        action={(_state, formData) =>
          saveWeightRecord(catId, formData, (input) =>
            createWeightRecord({ catId, input }),
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
