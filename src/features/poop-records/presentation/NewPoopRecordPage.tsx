"use client";

import { PoopIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { PoopRecordForm } from "./PoopRecordForm";
import styles from "./PoopRecordsPage.module.css";
import {
  CreatePoopRecordDocument,
  NewPoopRecordPageDocument,
  UpdatePoopRecordDocument,
} from "./poopRecords.generated";
import { savePoopRecord } from "./savePoopRecord";

/** うんち記録の追加 */
export function NewPoopRecordPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewPoopRecordPageDocument, { catId });
  const createPoopRecord = useGraphqlMutation(CreatePoopRecordDocument);
  // 記録は保存できて写真だけ失敗したとき、送り直しで二重に作らないために使う
  const updatePoopRecord = useGraphqlMutation(UpdatePoopRecordDocument);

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
      <PageTitle>{`${cat.name}のうんちを記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "うんち記録", href: `/cats/${catId}/poop-records` },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={PoopIcon}>
        {cat.name}のうんちを記録する
      </RecordPageHeading>
      <PoopRecordForm
        catId={catId}
        action={(_state, formData) =>
          savePoopRecord(
            formData,
            async (input) =>
              (await createPoopRecord({ catId, input })).createPoopRecord,
          )
        }
        updateAction={(id, _state, formData) =>
          savePoopRecord(
            formData,
            async (input) =>
              (await updatePoopRecord({ catId, id, input })).updatePoopRecord,
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
