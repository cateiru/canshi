"use client";

import { FoodProductIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbArchive, TbPencil, TbPlus } from "react-icons/tb";
import { Breadcrumb, ButtonLink, IconButtonLink } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlDelete } from "@/features/graphql/presentation/client/useGraphqlDelete";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { HouseholdSections } from "@/features/households/presentation/HouseholdSections";
import {
  findFilterHousehold,
  householdSettingsBreadcrumbItems,
} from "@/features/households/presentation/householdFilter";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import {
  FOOD_PRODUCT_ARCHIVE_HINT,
  FOOD_PRODUCT_ARCHIVE_IN_PRESET_MESSAGE,
  FOOD_PRODUCT_IN_USE_MESSAGE,
} from "../domain/labels";
import { ArchiveFoodProductButton } from "./ArchiveFoodProductButton";
import { DeleteFoodProductButton } from "./DeleteFoodProductButton";
import { FoodProductCard } from "./FoodProductCard";
import styles from "./FoodProductsPage.module.css";
import {
  ArchiveFoodProductDocument,
  DeleteFoodProductDocument,
  FoodProductsPageDocument,
} from "./foodProducts.generated";
import { toFoodProductView } from "./foodProductView";
import { NoHouseholdState } from "./NoHouseholdState";
import { withHouseholdId } from "./paths";

/** 家ごとの開閉状態を保存する localStorage のキー */
function householdExpandedStorageKey(householdId: string) {
  return `canshi:food-products-household-expanded:${householdId}`;
}

/** ごはん商品の一覧 */
export function FoodProductsPage({
  householdId,
}: {
  /** URL で指定した家。家の詳細設定から来たときは、その家の商品だけを表示する */
  householdId: string | string[] | undefined;
}) {
  const query = useGraphqlQuery(FoodProductsPageDocument, {});
  const archiveFoodProduct = useGraphqlAction(
    ArchiveFoodProductDocument,
    query.reload,
  );
  const deleteFoodProduct = useGraphqlDelete(
    DeleteFoodProductDocument,
    query.reload,
  );

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { households } = query.data;
  const filterHousehold = findFilterHousehold(households, householdId);
  const groups = (filterHousehold ? [filterHousehold] : households).map(
    (household) => ({
      household,
      items: household.foodProducts.map(({ usedIn, ...foodProduct }) => ({
        ...toFoodProductView(foodProduct),
        usedIn,
      })),
    }),
  );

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
        <NoHouseholdState />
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
                {household.archivedFoodProducts.length > 0 ? (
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
                  const inPreset =
                    foodProduct.usedIn.includes("FEEDING_PRESET");
                  // プリセットを消しても削除できないため、両方に使われているときは、ごはん記録を理由にする
                  const usage = foodProduct.usedIn.includes("FEEDING_RECORD")
                    ? "feedingRecord"
                    : inPreset
                      ? "feedingPreset"
                      : undefined;
                  return (
                    <li key={foodProduct.id}>
                      <FoodProductCard
                        className={styles.productCard}
                        foodProduct={foodProduct}
                        thumbnailUrl={foodProduct.images[0]?.thumbnailUrl}
                        actions={
                          <>
                            <IconButtonLink
                              href={`/food-products/${foodProduct.id}/edit`}
                              icon={TbPencil}
                              aria-label="編集する"
                              title="編集する"
                            />
                            <ArchiveFoodProductButton
                              onArchive={() =>
                                archiveFoodProduct({ id: foodProduct.id })
                              }
                              foodProductName={foodProduct.name}
                              inPresetMessage={
                                inPreset
                                  ? FOOD_PRODUCT_ARCHIVE_IN_PRESET_MESSAGE
                                  : undefined
                              }
                            />
                            <DeleteFoodProductButton
                              onDelete={() =>
                                deleteFoodProduct({ id: foodProduct.id })
                              }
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
