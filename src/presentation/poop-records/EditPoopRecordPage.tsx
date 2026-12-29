import { PoopIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/domain/cats/memorial";
import { GraphqlQueryFallback } from "@/presentation/graphql/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/presentation/graphql/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/presentation/graphql/client/useGraphqlQuery";
import { notFound } from "@/presentation/navigation/router";
import { PageTitle } from "@/presentation/shared/PageTitle";
import { RecordPageHeading } from "@/presentation/shared/RecordPageHeading";
import { PoopRecordForm } from "./PoopRecordForm";
import styles from "./PoopRecordsPage.module.css";
import {
  EditPoopRecordPageDocument,
  UpdatePoopRecordDocument,
} from "./poopRecords.generated";
import { savePoopRecord } from "./savePoopRecord";

/** うんち記録の編集 */
export function EditPoopRecordPage({
  catId,
  poopRecordId,
}: {
  catId: string;
  poopRecordId: string;
}) {
  const query = useGraphqlQuery(
    EditPoopRecordPageDocument,
    { catId, id: poopRecordId },
    { forEditing: true },
  );
  const updatePoopRecord = useGraphqlMutation(UpdatePoopRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, poopRecord } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !poopRecord || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}のうんち記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "うんち記録", href: `/cats/${catId}/poop-records` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={PoopIcon}>
        {cat.name}のうんち記録を編集する
      </RecordPageHeading>
      <PoopRecordForm
        catId={catId}
        action={(_state, formData) =>
          savePoopRecord(
            formData,
            async (input) =>
              (await updatePoopRecord({ catId, id: poopRecord.id, input }))
                .updatePoopRecord,
          )
        }
        poopRecord={poopRecord}
        submitLabel="更新する"
      />
    </main>
  );
}
