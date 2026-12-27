"use client";

import { BrushingIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { BrushingRecordForm } from "./BrushingRecordForm";
import styles from "./BrushingRecordsPage.module.css";
import {
  CreateBrushingRecordDocument,
  NewBrushingRecordPageDocument,
} from "./brushingRecords.generated";
import { saveBrushingRecord } from "./saveBrushingRecord";

/** ブラッシング記録の追加 */
export function NewBrushingRecordPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewBrushingRecordPageDocument, { catId });
  const createBrushingRecord = useGraphqlMutation(CreateBrushingRecordDocument);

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
      <PageTitle>{`${cat.name}のブラッシングを記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          {
            label: "ブラッシング記録",
            href: `/cats/${catId}/brushing-records`,
          },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={BrushingIcon}>
        {cat.name}のブラッシングを記録する
      </RecordPageHeading>
      <BrushingRecordForm
        action={(_state, formData) =>
          saveBrushingRecord(catId, formData, (input) =>
            createBrushingRecord({ catId, input }),
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
