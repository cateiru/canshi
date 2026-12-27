"use client";

import { FoodProductIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbArchive } from "react-icons/tb";
import { Breadcrumb } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { HouseholdSections } from "@/features/households/presentation/HouseholdSections";
import { findFilterHousehold } from "@/features/households/presentation/householdFilter";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { FoodProductCard } from "./FoodProductCard";
import styles from "./FoodProductsPage.module.css";
import {
  FoodProductArchivePageDocument,
  RestoreFoodProductDocument,
} from "./foodProducts.generated";
import { toFoodProductView } from "./foodProductView";
import { foodProductsBreadcrumbItems } from "./paths";
import { RestoreFoodProductButton } from "./RestoreFoodProductButton";

/** 家ごとの開閉状態を保存する localStorage のキー */
function householdExpandedStorageKey(householdId: string) {
  return `canshi:food-products-archive-household-expanded:${householdId}`;
}

/** 保管庫に移したごはん商品の一覧。戻すことだけができ、編集・削除はできない */
export function FoodProductArchivePage({
  householdId,
}: {
  /** URL で指定した家。家を指定した商品一覧から来たときは、その家の商品だけを表示する */
  householdId: string | string[] | undefined;
}) {
  const query = useGraphqlQuery(FoodProductArchivePageDocument, {});
  const restoreFoodProduct = useGraphqlAction(
    RestoreFoodProductDocument,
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
      items: household.foodProducts.map(toFoodProductView),
    }),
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
                      thumbnailUrl={foodProduct.images[0]?.thumbnailUrl}
                      actions={
                        <RestoreFoodProductButton
                          onRestore={() =>
                            restoreFoodProduct({ id: foodProduct.id })
                          }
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
