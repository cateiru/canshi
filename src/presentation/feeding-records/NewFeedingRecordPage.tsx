import { FeedingIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb, ButtonLink, RecordEmptyState } from "@/components/ui";
import { isMemorialCat } from "@/domain/cats/memorial";
import { withHouseholdId } from "@/presentation/food-products/paths";
import { GraphqlQueryFallback } from "@/presentation/graphql/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/presentation/graphql/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/presentation/graphql/client/useGraphqlQuery";
import { notFound } from "@/presentation/navigation/router";
import { PageTitle } from "@/presentation/shared/PageTitle";
import { RecordPageHeading } from "@/presentation/shared/RecordPageHeading";
import { FeedingRecordForm } from "./FeedingRecordForm";
import styles from "./FeedingRecordsPage.module.css";
import { toFeedingRecordFormChoices } from "./feedingRecordFormView";
import {
  CreateFeedingRecordDocument,
  NewFeedingRecordPageDocument,
} from "./feedingRecords.generated";
import { saveFeedingRecord } from "./saveFeedingRecord";

/** ごはんの記録の追加 */
export function NewFeedingRecordPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewFeedingRecordPageDocument, { catId });
  const createFeedingRecord = useGraphqlMutation(CreateFeedingRecordDocument);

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
  const { foodProducts, presets } = toFeedingRecordFormChoices(cat.household);

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}のごはんを記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "ごはん記録", href: `/cats/${catId}/feeding-records` },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={FeedingIcon}>
        {cat.name}のごはんを記録する
      </RecordPageHeading>
      {foodProducts.length === 0 ? (
        <RecordEmptyState
          actions={
            <ButtonLink
              href={withHouseholdId("/food-products/add", cat.household)}
              variant="primary"
              className={styles.createButton}
            >
              商品を登録する
            </ButtonLink>
          }
        >
          先にごはん商品を登録してください。
        </RecordEmptyState>
      ) : (
        <FeedingRecordForm
          action={(_state, formData) =>
            saveFeedingRecord(catId, formData, (input) =>
              createFeedingRecord({ catId, input }),
            )
          }
          foodProducts={foodProducts}
          recentFoodProductId={cat.recentFoodProducts[0]?.id}
          presets={presets}
          presetHouseholdId={cat.household.id}
          submitLabel="記録する"
        />
      )}
    </main>
  );
}
