import { FeedingIcon } from "@canshi/shared/ui/RecordIcons";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/ui";
import { getWritableCat } from "@/features/auth/presentation/session";
import { catPageMetadata } from "@/features/cats/presentation/catPageMetadata";
import { listFeedingPresets } from "@/features/feeding-presets/infrastructure/queries";
import {
  getFeedingRecordById,
  listRecentlyUsedFoodProductIds,
} from "@/features/feeding-records/infrastructure/queries";
import { updateFeedingRecordAction } from "@/features/feeding-records/presentation/actions";
import { FeedingRecordForm } from "@/features/feeding-records/presentation/FeedingRecordForm";
import {
  listFoodProductImageUrls,
  listFoodProductsForRecordEdit,
} from "@/features/food-products/infrastructure/queries";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import styles from "../../page.module.css";

export const dynamic = "force-dynamic";

export const generateMetadata = catPageMetadata(
  (catName) => `${catName}のごはん記録を編集する`,
);

type EditFeedingRecordPageProps = {
  params: Promise<{ catId: string; feedingRecordId: string }>;
};

export default async function EditFeedingRecordPage({
  params,
}: EditFeedingRecordPageProps) {
  const { catId, feedingRecordId } = await params;
  const [cat, feedingRecord] = await Promise.all([
    getWritableCat(catId),
    getFeedingRecordById(feedingRecordId),
  ]);

  if (!cat?.householdId || !feedingRecord || feedingRecord.catId !== catId) {
    notFound();
  }

  const [foodProducts, recentlyUsedFoodProductIds, presets] = await Promise.all(
    [
      // 記録がもともと使っている商品は、保管庫にあっても選択肢に残す
      listFoodProductsForRecordEdit(
        cat.householdId,
        feedingRecord.items.map((item) => item.foodProductId),
      ),
      listRecentlyUsedFoodProductIds(catId, cat.householdId),
      listFeedingPresets(cat.householdId),
    ],
  );
  const foodProductImageUrls = await listFoodProductImageUrls(
    foodProducts.map((foodProduct) => foodProduct.id),
  );

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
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
        action={updateFeedingRecordAction.bind(null, catId, feedingRecord.id)}
        foodProducts={foodProducts}
        foodProductImageUrls={foodProductImageUrls}
        recentlyUsedFoodProductIds={recentlyUsedFoodProductIds}
        presets={presets}
        feedingRecord={feedingRecord}
        submitLabel="更新する"
      />
    </main>
  );
}
