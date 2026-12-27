"use client";

import { VomitIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { saveVomitRecord } from "./saveVomitRecord";
import { VomitRecordForm } from "./VomitRecordForm";
import styles from "./VomitRecordsPage.module.css";
import {
  EditVomitRecordPageDocument,
  UpdateVomitRecordDocument,
} from "./vomitRecords.generated";

/** 嘔吐記録の編集 */
export function EditVomitRecordPage({
  catId,
  vomitRecordId,
}: {
  catId: string;
  vomitRecordId: string;
}) {
  const query = useGraphqlQuery(
    EditVomitRecordPageDocument,
    { catId, id: vomitRecordId },
    { forEditing: true },
  );
  const updateVomitRecord = useGraphqlMutation(UpdateVomitRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, vomitRecord } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !vomitRecord || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の嘔吐記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "嘔吐記録", href: `/cats/${catId}/vomit-records` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={VomitIcon}>
        {cat.name}の嘔吐記録を編集する
      </RecordPageHeading>
      <VomitRecordForm
        catId={catId}
        action={(_state, formData) =>
          saveVomitRecord(
            formData,
            async (input) =>
              (await updateVomitRecord({ catId, id: vomitRecord.id, input }))
                .updateVomitRecord,
          )
        }
        vomitRecord={vomitRecord}
        submitLabel="更新する"
      />
    </main>
  );
}
