import { FoodProductIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import type { Metadata } from "next";
import { TbArchive } from "react-icons/tb";
import { Breadcrumb } from "@/components/ui";
import { requireUser } from "@/features/auth/presentation/session";
import {
  listArchivedFoodProductsForUser,
  listFoodProductImageUrls,
} from "@/features/food-products/infrastructure/queries";
import { restoreFoodProductAction } from "@/features/food-products/presentation/actions";
import { FoodProductCard } from "@/features/food-products/presentation/FoodProductCard";
import { foodProductsBreadcrumbItems } from "@/features/food-products/presentation/paths";
import { RestoreFoodProductButton } from "@/features/food-products/presentation/RestoreFoodProductButton";
import { listHouseholdsForUser } from "@/features/households/infrastructure/queries";
import { groupByHousehold } from "@/features/households/presentation/groupCats";
import { HouseholdSections } from "@/features/households/presentation/HouseholdSections";
import { findFilterHousehold } from "@/features/households/presentation/householdFilter";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ごはん商品の保管庫",
};

/** 家ごとの開閉状態を保存する localStorage のキー */
function householdExpandedStorageKey(householdId: string) {
  return `canshi:food-products-archive-household-expanded:${householdId}`;
}

type FoodProductArchivePageProps = {
  // 家を指定した商品一覧から来たときは、その家の商品だけを表示する
  searchParams: Promise<{ householdId?: string | string[] }>;
};

/** 保管庫に移したごはん商品の一覧。戻すことだけができ、編集・削除はできない */
export default async function FoodProductArchivePage({
  searchParams,
}: FoodProductArchivePageProps) {
  const { householdId } = await searchParams;
  const user = await requireUser();
  const [householdList, foodProductList] = await Promise.all([
    listHouseholdsForUser(user.id),
    listArchivedFoodProductsForUser(user.id),
  ]);
  const filterHousehold = findFilterHousehold(householdList, householdId);
  const groups = groupByHousehold(
    filterHousehold ? [filterHousehold] : householdList,
    foodProductList,
  );
  const imageUrls = await listFoodProductImageUrls(
    groups.flatMap(({ items }) => items.map((foodProduct) => foodProduct.id)),
  );

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          ...foodProductsBreadcrumbItems(filterHousehold),
          { label: "保管庫" },
        ]}
      />

      <RecordPageHeading icon={TbArchive}>ごはん商品の保管庫</RecordPageHeading>
      <p>
        もう使わないごはん商品をしまっておく場所です。保管庫の商品は、ごはん商品一覧や、ごはんを記録するときの選択肢に表示されません。編集・削除したいときは、保管庫から戻してください。
      </p>

      {groups.length === 0 ? (
        <Surface className={styles.emptyState}>
          <ScaledIcon icon={FoodProductIcon} aria-hidden="true" size={32} />
          <p>所属している家がありません。</p>
        </Surface>
      ) : (
        <HouseholdSections
          groups={groups}
          storageKey={householdExpandedStorageKey}
          countLabel={(count) => `${count}件`}
          className={styles.households}
        >
          {({ items }) =>
            items.length === 0 ? (
              <Surface className={styles.emptyState}>
                <ScaledIcon icon={TbArchive} aria-hidden="true" size={32} />
                <p>保管庫にごはん商品はありません。</p>
              </Surface>
            ) : (
              <ul className={styles.list}>
                {items.map((foodProduct) => (
                  <li key={foodProduct.id}>
                    <FoodProductCard
                      className={styles.productCard}
                      foodProduct={foodProduct}
                      thumbnailUrl={imageUrls[foodProduct.id]}
                      actions={
                        <RestoreFoodProductButton
                          action={restoreFoodProductAction.bind(
                            null,
                            foodProduct.id,
                          )}
                          foodProductName={foodProduct.name}
                        />
                      }
                    />
                  </li>
                ))}
              </ul>
            )
          }
        </HouseholdSections>
      )}
    </main>
  );
}
