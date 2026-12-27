"use client";

import { Breadcrumb } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { readFormHouseholdId } from "@/features/households/presentation/formHousehold";
import { findFilterHousehold } from "@/features/households/presentation/householdFilter";
import { ReplaceNavigation } from "@/features/navigation/ReplaceNavigation";
import { FoodProductForm } from "./FoodProductForm";
import styles from "./FoodProductsPage.module.css";
import {
  CreateFoodProductDocument,
  FoodProductHouseholdsDocument,
  UpdateFoodProductDocument,
} from "./foodProducts.generated";
import { NoHouseholdState } from "./NoHouseholdState";
import { foodProductsBreadcrumbItems, withHouseholdId } from "./paths";
import { saveFoodProduct } from "./saveFoodProduct";

/** ごはん商品の、手動での登録 */
export function NewFoodProductPage({
  householdId,
}: {
  /**
   * URL で指定した家。商品一覧の家のまとまりや、ごはん記録の画面から来たときに、その家を最初から
   * 選んでおく。このときパンくずと保存後の遷移先も、その家の商品一覧にする
   */
  householdId: string | string[] | undefined;
}) {
  const query = useGraphqlQuery(FoodProductHouseholdsDocument, {});
  const createFoodProduct = useGraphqlMutation(CreateFoodProductDocument);
  // 商品は保存できて画像だけ失敗したとき、送り直しで二重に作らないために使う
  const updateFoodProduct = useGraphqlMutation(UpdateFoodProductDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { households } = query.data;
  // 所属していない家の ID が指定された場合は、先頭の家を選んでおく
  const filterHousehold = findFilterHousehold(households, householdId);
  const addHref = withHouseholdId("/food-products/add", filterHousehold);

  return (
    <main className={styles.main}>
      {/* 登録方法を選び直すときは今のページを履歴に残さない（保存・追加の後に戻ると、
          登録を始めた画面に戻るようにする） */}
      <ReplaceNavigation href={addHref}>
        <Breadcrumb
          items={[
            ...foodProductsBreadcrumbItems(filterHousehold),
            { label: "登録する", href: addHref, replace: true },
            { label: "手動で入力する" },
          ]}
        />
      </ReplaceNavigation>

      <h1>ごはん商品を登録する</h1>
      {households.length === 0 ? (
        <NoHouseholdState />
      ) : (
        <FoodProductForm
          action={(_state, formData) =>
            saveFoodProduct(
              formData,
              async (input) =>
                (
                  await createFoodProduct({
                    input: {
                      ...input,
                      householdId: readFormHouseholdId(formData) ?? "",
                    },
                  })
                ).createFoodProduct,
            )
          }
          updateAction={(id, _state, formData) =>
            saveFoodProduct(
              formData,
              async (input) =>
                (await updateFoodProduct({ id, input })).updateFoodProduct,
            )
          }
          households={households}
          defaultHouseholdId={filterHousehold?.id}
          submitLabel="登録する"
        />
      )}
    </main>
  );
}
