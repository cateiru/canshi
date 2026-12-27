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
  CreateShampooRecordDocument,
  NewShampooRecordPageDocument,
} from "./shampooRecords.generated";

/** シャンプー記録の追加 */
export function NewShampooRecordPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewShampooRecordPageDocument, { catId });
  const createShampooRecord = useGraphqlMutation(CreateShampooRecordDocument);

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
      <PageTitle>{`${cat.name}のシャンプーを記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "シャンプー記録", href: `/cats/${catId}/shampoo-records` },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={ShampooIcon}>
        {cat.name}のシャンプーを記録する
      </RecordPageHeading>
      <ShampooRecordForm
        action={(_state, formData) =>
          saveShampooRecord(catId, formData, (input) =>
            createShampooRecord({ catId, input }),
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
