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
  CreateVomitRecordDocument,
  NewVomitRecordPageDocument,
  UpdateVomitRecordDocument,
} from "./vomitRecords.generated";

/** 嘔吐記録の追加 */
export function NewVomitRecordPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewVomitRecordPageDocument, { catId });
  const createVomitRecord = useGraphqlMutation(CreateVomitRecordDocument);
  // 記録は保存できて写真だけ失敗したとき、送り直しで二重に作らないために使う
  const updateVomitRecord = useGraphqlMutation(UpdateVomitRecordDocument);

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
      <PageTitle>{`${cat.name}の嘔吐を記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "嘔吐記録", href: `/cats/${catId}/vomit-records` },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={VomitIcon}>
        {cat.name}の嘔吐を記録する
      </RecordPageHeading>
      <VomitRecordForm
        catId={catId}
        action={(_state, formData) =>
          saveVomitRecord(
            formData,
            async (input) =>
              (await createVomitRecord({ catId, input })).createVomitRecord,
          )
        }
        updateAction={(id, _state, formData) =>
          saveVomitRecord(
            formData,
            async (input) =>
              (await updateVomitRecord({ catId, id, input })).updateVomitRecord,
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
