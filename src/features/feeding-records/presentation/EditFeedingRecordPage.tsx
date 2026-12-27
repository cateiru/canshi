"use client";

import { FeedingIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { FeedingRecordForm } from "./FeedingRecordForm";
import styles from "./FeedingRecordsPage.module.css";
import {
  archivedFoodProductsOf,
  toFeedingRecordFormChoices,
  toFeedingRecordInitialValues,
} from "./feedingRecordFormView";
import {
  EditFeedingRecordPageDocument,
  UpdateFeedingRecordDocument,
} from "./feedingRecords.generated";
import { saveFeedingRecord } from "./saveFeedingRecord";

/** ごはんの記録の編集 */
export function EditFeedingRecordPage({
  catId,
  feedingRecordId,
}: {
  catId: string;
  feedingRecordId: string;
}) {
  const query = useGraphqlQuery(
    EditFeedingRecordPageDocument,
    { catId, id: feedingRecordId },
    { forEditing: true },
  );
  const updateFeedingRecord = useGraphqlMutation(UpdateFeedingRecordDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, feedingRecord } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !feedingRecord || isMemorialCat(cat)) {
    notFound();
  }
  const { foodProducts, presets } = toFeedingRecordFormChoices(cat.household);

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}のごはん記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "ごはん記録", href: `/cats/${catId}/feeding-records` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={FeedingIcon}>
        {cat.name}のごはん記録を編集する
      </RecordPageHeading>
      <FeedingRecordForm
        action={(_state, formData) =>
          saveFeedingRecord(catId, formData, (input) =>
            updateFeedingRecord({ catId, id: feedingRecordId, input }),
          )
        }
        foodProducts={[
          ...foodProducts,
          ...archivedFoodProductsOf(feedingRecord, cat.household.id),
        ]}
        presets={presets}
        feedingRecord={toFeedingRecordInitialValues(feedingRecord)}
        submitLabel="更新する"
      />
    </main>
  );
}
