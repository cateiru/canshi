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
  EditBrushingRecordPageDocument,
  UpdateBrushingRecordDocument,
} from "./brushingRecords.generated";
import { saveBrushingRecord } from "./saveBrushingRecord";

/** ブラッシング記録の編集 */
export function EditBrushingRecordPage({
  catId,
  brushingRecordId,
}: {
  catId: string;
  brushingRecordId: string;
}) {
  const query = useGraphqlQuery(
    EditBrushingRecordPageDocument,
    { catId, id: brushingRecordId },
    { forEditing: true },
  );
  const updateBrushingRecord = useGraphqlMutation(UpdateBrushingRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, brushingRecord } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !brushingRecord || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}のブラッシング記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          {
            label: "ブラッシング記録",
            href: `/cats/${catId}/brushing-records`,
          },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={BrushingIcon}>
        {cat.name}のブラッシング記録を編集する
      </RecordPageHeading>
      <BrushingRecordForm
        action={(_state, formData) =>
          saveBrushingRecord(catId, formData, (input) =>
            updateBrushingRecord({ catId, id: brushingRecord.id, input }),
          )
        }
        brushingRecord={brushingRecord}
        submitLabel="更新する"
      />
    </main>
  );
}
