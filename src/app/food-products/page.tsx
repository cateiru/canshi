import { FoodProductIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import type { Metadata } from "next";
import { TbArchive, TbPencil, TbPlus } from "react-icons/tb";
import { Breadcrumb, ButtonLink, IconButtonLink } from "@/components/ui";
import { requireUser } from "@/features/auth/presentation/session";
import {
  FOOD_PRODUCT_ARCHIVE_HINT,
  FOOD_PRODUCT_ARCHIVE_IN_PRESET_MESSAGE,
  FOOD_PRODUCT_IN_USE_MESSAGE,
} from "@/features/food-products/domain/labels";
import {
  listArchivedFoodProductsForUser,
  listFoodProductIdsInPresets,
  listFoodProductImageUrls,
  listFoodProductsForUser,
  listFoodProductUsages,
} from "@/features/food-products/infrastructure/queries";
import { ArchiveFoodProductButton } from "@/features/food-products/presentation/ArchiveFoodProductButton";
import {
  archiveFoodProductAction,
  deleteFoodProductAction,
} from "@/features/food-products/presentation/actions";
import { DeleteFoodProductButton } from "@/features/food-products/presentation/DeleteFoodProductButton";
import { FoodProductCard } from "@/features/food-products/presentation/FoodProductCard";
import styles from "@/features/food-products/presentation/FoodProductsPage.module.css";
import { withHouseholdId } from "@/features/food-products/presentation/paths";
import { listHouseholdsForUser } from "@/features/households/infrastructure/queries";
import { groupByHousehold } from "@/features/households/presentation/groupCats";
import { HouseholdSections } from "@/features/households/presentation/HouseholdSections";
import {
  findFilterHousehold,
  householdSettingsBreadcrumbItems,
} from "@/features/households/presentation/householdFilter";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ごはん商品一覧",
};

/** 家ごとの開閉状態を保存する localStorage のキー */
function householdExpandedStorageKey(householdId: string) {
  return `canshi:food-products-household-expanded:${householdId}`;
}

type FoodProductsPageProps = {
  // 家の詳細設定から来たときは、その家の商品だけを表示する
  searchParams: Promise<{ householdId?: string | string[] }>;
};

export default async function FoodProductsPage({
  searchParams,
}: FoodProductsPageProps) {
  const { householdId } = await searchParams;
  const user = await requireUser();
  const [householdList, foodProductList, archivedList] = await Promise.all([
    listHouseholdsForUser(user.id),
    listFoodProductsForUser(user.id),
    listArchivedFoodProductsForUser(user.id),
  ]);
  const filterHousehold = findFilterHousehold(householdList, householdId);
  const groups = groupByHousehold(
    filterHousehold ? [filterHousehold] : householdList,
    foodProductList,
  );
  const productIds = groups.flatMap(({ items }) =>
    items.map((foodProduct) => foodProduct.id),
  );
  // ごはん記録・プリセットに使われている商品は削除できず、プリセットに使われている商品は保管庫に
  // 移せないため、それぞれのボタンで理由を表示する
  const [imageUrls, usages, idsInPresets] = await Promise.all([
    listFoodProductImageUrls(productIds),
    listFoodProductUsages(productIds),
    listFoodProductIdsInPresets(productIds),
  ]);

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={
          filterHousehold
            ? householdSettingsBreadcrumbItems(
                filterHousehold,
                "ごはん商品一覧",
              )
            : [
                { label: "トップ", href: "/cats" },
                { label: "設定", href: "/settings" },
                { label: "ごはん商品一覧" },
              ]
        }
      />

      <div className={styles.header}>
        <RecordPageHeading icon={FoodProductIcon}>
          ごはん商品一覧
        </RecordPageHeading>
        <div className={styles.headerActions}>
          <ButtonLink
            href={withHouseholdId("/food-products/archive", filterHousehold)}
            variant="secondary"
            leftIcon={TbArchive}
          >
            保管庫
          </ButtonLink>
          <ButtonLink
            href={withHouseholdId("/food-products/add", filterHousehold)}
            variant="primary"
            leftIcon={TbPlus}
          >
            商品を登録する
          </ButtonLink>
        </div>
      </div>

      {groups.length === 0 ? (
        <Surface className={styles.emptyState}>
          <ScaledIcon icon={FoodProductIcon} aria-hidden="true" size={32} />
          <p>所属している家がありません。</p>
          <p>
            ごはん商品を登録するには家が必要です。設定の「家の設定」から家を作成してください。
          </p>
        </Surface>
      ) : (
        <HouseholdSections
          groups={groups}
          storageKey={householdExpandedStorageKey}
          countLabel={(count) => `${count}件`}
          className={styles.households}
        >
          {({ household, items }) =>
            items.length === 0 ? (
              <Surface className={styles.emptyState}>
                <ScaledIcon
                  icon={FoodProductIcon}
                  aria-hidden="true"
                  size={32}
                />
                {archivedList.some(
                  (foodProduct) => foodProduct.householdId === household.id,
                ) ? (
                  <>
                    <p>ごはん商品はすべて保管庫にあります。</p>
                    <div className={styles.emptyActions}>
                      <ButtonLink
                        href={withHouseholdId(
                          "/food-products/archive",
                          household,
                        )}
                        leftIcon={TbArchive}
                      >
                        保管庫を見る
                      </ButtonLink>
                    </div>
                  </>
                ) : (
                  <>
                    <p>まだごはん商品が登録されていません。</p>
                    <div className={styles.emptyActions}>
                      {/* 登録画面でこの家を最初から選んでおく */}
                      <ButtonLink
                        href={withHouseholdId("/food-products/add", household)}
                        variant="primary"
                      >
                        最初の商品を登録する
                      </ButtonLink>
                    </div>
                  </>
                )}
              </Surface>
            ) : (
              <ul className={styles.list}>
                {items.map((foodProduct) => {
                  const usage = usages.get(foodProduct.id);
                  return (
                    <li key={foodProduct.id}>
                      <FoodProductCard
                        className={styles.productCard}
                        foodProduct={foodProduct}
                        thumbnailUrl={imageUrls[foodProduct.id]}
                        actions={
                          <>
                            <IconButtonLink
                              href={`/food-products/${foodProduct.id}/edit`}
                              icon={TbPencil}
                              aria-label="編集する"
                              title="編集する"
                            />
                            <ArchiveFoodProductButton
                              action={archiveFoodProductAction.bind(
                                null,
                                foodProduct.id,
                              )}
                              foodProductName={foodProduct.name}
                              inPresetMessage={
                                idsInPresets.has(foodProduct.id)
                                  ? FOOD_PRODUCT_ARCHIVE_IN_PRESET_MESSAGE
                                  : undefined
                              }
                            />
                            <DeleteFoodProductButton
                              action={deleteFoodProductAction.bind(
                                null,
                                foodProduct.id,
                              )}
                              foodProductName={foodProduct.name}
                              inUseMessage={
                                usage
                                  ? FOOD_PRODUCT_IN_USE_MESSAGE[usage]
                                  : undefined
                              }
                              inUseHint={
                                usage === "feedingRecord"
                                  ? FOOD_PRODUCT_ARCHIVE_HINT
                                  : undefined
                              }
                            />
                          </>
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            )
          }
        </HouseholdSections>
      )}
    </main>
  );
}
