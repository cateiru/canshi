"use client";

import { TbPencil, TbSearch } from "react-icons/tb";
import { Breadcrumb, NavCard } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { findFilterHousehold } from "@/features/households/presentation/householdFilter";
import { ReplaceNavigation } from "@/features/navigation/ReplaceNavigation";
import styles from "./FoodProductsPage.module.css";
import { FoodProductHouseholdsDocument } from "./foodProducts.generated";
import { NoHouseholdState } from "./NoHouseholdState";
import { foodProductsBreadcrumbItems, withHouseholdId } from "./paths";

/** ごはん商品の登録方法（共通のごはん商品から探す・手動で入力する）を選ぶ */
export function AddFoodProductPage({
  householdId,
}: {
  /** URL で指定した家。家の商品一覧やごはん記録の画面から来たときに、検索・手動の登録へ引き継ぐ */
  householdId: string | string[] | undefined;
}) {
  const query = useGraphqlQuery(FoodProductHouseholdsDocument, {});

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { households } = query.data;
  const filterHousehold = findFilterHousehold(households, householdId);
  const searchHref = withHouseholdId("/food-products/search", filterHousehold);
  const newHref = withHouseholdId("/food-products/new", filterHousehold);

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          ...foodProductsBreadcrumbItems(filterHousehold),
          { label: "登録する" },
        ]}
      />

      <h1>ごはん商品を登録する</h1>
      {households.length === 0 ? (
        <NoHouseholdState />
      ) : (
        <ul className={styles.list}>
          <li>
            {/* 選択ページを履歴に残さない（保存・追加の後に戻ると、登録を始めた画面に戻るようにする） */}
            <ReplaceNavigation href={searchHref}>
              <NavCard
                replace
                href={searchHref}
                icon={TbSearch}
                title="共通のごはん商品から探す"
                titleAs="h2"
                description="商品名やメーカー名で検索し、画像付きの候補から選ぶだけで登録できます。登録した後も自由に編集できます。"
              />
            </ReplaceNavigation>
          </li>
          <li>
            <ReplaceNavigation href={newHref}>
              <NavCard
                replace
                href={newHref}
                icon={TbPencil}
                title="手動で入力する"
                titleAs="h2"
                description="商品名・カロリー・内容量などを自分で入力して登録します。"
              />
            </ReplaceNavigation>
          </li>
        </ul>
      )}
    </main>
  );
}
