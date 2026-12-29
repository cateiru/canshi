import { ShampooIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/domain/cats/memorial";
import { GraphqlQueryFallback } from "@/presentation/graphql/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/presentation/graphql/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/presentation/graphql/client/useGraphqlQuery";
import { notFound } from "@/presentation/navigation/router";
import { PageTitle } from "@/presentation/shared/PageTitle";
import { RecordPageHeading } from "@/presentation/shared/RecordPageHeading";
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
