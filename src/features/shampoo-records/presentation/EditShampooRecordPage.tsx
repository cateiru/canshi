"use client";

import { ShampooIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { ShampooRecordForm } from "./ShampooRecordForm";
import styles from "./ShampooRecordsPage.module.css";
import { saveShampooRecord } from "./saveShampooRecord";
import {
  EditShampooRecordPageDocument,
  UpdateShampooRecordDocument,
} from "./shampooRecords.generated";

/** シャンプー記録の編集 */
export function EditShampooRecordPage({
  catId,
  shampooRecordId,
}: {
  catId: string;
  shampooRecordId: string;
}) {
  const query = useGraphqlQuery(
    EditShampooRecordPageDocument,
    { catId, id: shampooRecordId },
    { forEditing: true },
  );
  const updateShampooRecord = useGraphqlMutation(UpdateShampooRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, shampooRecord } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !shampooRecord || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}のシャンプー記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "シャンプー記録", href: `/cats/${catId}/shampoo-records` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={ShampooIcon}>
        {cat.name}のシャンプー記録を編集する
      </RecordPageHeading>
      <ShampooRecordForm
        action={(_state, formData) =>
          saveShampooRecord(catId, formData, (input) =>
            updateShampooRecord({ catId, id: shampooRecord.id, input }),
          )
        }
        shampooRecord={shampooRecord}
        submitLabel="更新する"
      />
    </main>
  );
}
