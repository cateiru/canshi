"use client";

import { useEffect } from "react";
import { Breadcrumb } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound, useRouter } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { FoodProductForm } from "./FoodProductForm";
import styles from "./FoodProductsPage.module.css";
import {
  EditFoodProductPageDocument,
  UpdateFoodProductDocument,
} from "./foodProducts.generated";
import { toFoodProductView } from "./foodProductView";
import { foodProductsBreadcrumbItems } from "./paths";
import { saveFoodProduct } from "./saveFoodProduct";

/** ごはん商品の編集 */
export function EditFoodProductPage({
  foodProductId,
}: {
  foodProductId: string;
}) {
  const router = useRouter();
  const query = useGraphqlQuery(
    EditFoodProductPageDocument,
    { id: foodProductId },
    { forEditing: true },
  );
  const updateFoodProduct = useGraphqlMutation(UpdateFoodProductDocument);

  // 保管庫の商品は編集できない。一覧を開いた後に保管庫へ移されたときなどは、戻せるよう保管庫へ移動する
  const isArchived =
    query.status === "success" && query.data.foodProduct?.archivedAt != null;
  useEffect(() => {
    if (isArchived) {
      router.replace("/food-products/archive");
    }
  }, [isArchived, router]);

  if (query.status !== "success" || isArchived) {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback
          query={
            query.status === "success"
              ? { status: "loading", reload: query.reload }
              : query
          }
        />
      </main>
    );
  }
  if (!query.data.foodProduct) {
    notFound();
  }
  const foodProduct = toFoodProductView(query.data.foodProduct);

  return (
    <main className={styles.main}>
      <PageTitle>{`${foodProduct.name}を編集する`}</PageTitle>
      <Breadcrumb
        items={[...foodProductsBreadcrumbItems(null), { label: "編集する" }]}
      />

      <h1>{foodProduct.name}を編集する</h1>
      <FoodProductForm
        action={(_state, formData) =>
          saveFoodProduct(
            formData,
            async (input) =>
              (await updateFoodProduct({ id: foodProduct.id, input }))
                .updateFoodProduct,
          )
        }
        foodProduct={foodProduct}
        submitLabel="更新する"
      />
    </main>
  );
}
