import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Breadcrumb } from "@/components/ui";
import { requireUser } from "@/features/auth/presentation/session";
import { isArchivedFoodProduct } from "@/features/food-products/domain/foodProduct";
import { FOOD_PRODUCT_MEDIA_TYPE } from "@/features/food-products/domain/media";
import { getFoodProductForUser } from "@/features/food-products/infrastructure/queries";
import { updateFoodProductAction } from "@/features/food-products/presentation/actions";
import { FoodProductForm } from "@/features/food-products/presentation/FoodProductForm";
import styles from "@/features/food-products/presentation/FoodProductsPage.module.css";
import { resolveMediaLimits } from "@/features/media/domain/limits";
import { toMediaAssetView } from "@/features/media/domain/view";
import { listMediaAssetsByRecord } from "@/features/media/infrastructure/queries";

export const dynamic = "force-dynamic";

type EditFoodProductPageProps = {
  params: Promise<{ foodProductId: string }>;
};

export async function generateMetadata({
  params,
}: EditFoodProductPageProps): Promise<Metadata> {
  const { foodProductId } = await params;
  const user = await requireUser();
  const foodProduct = await getFoodProductForUser(user.id, foodProductId);
  return foodProduct ? { title: `${foodProduct.name}を編集する` } : {};
}

export default async function EditFoodProductPage({
  params,
}: EditFoodProductPageProps) {
  const { foodProductId } = await params;
  const user = await requireUser();
  // 別の家の商品は、存在しない商品と区別せずに 404 にする
  const foodProduct = await getFoodProductForUser(user.id, foodProductId);

  if (!foodProduct) {
    notFound();
  }
  // 保管庫の商品は編集できない。一覧を開いた後に保管庫へ移されたときなどは、戻せるよう保管庫へ移動する
  if (isArchivedFoodProduct(foodProduct)) {
    redirect("/food-products/archive");
  }

  const mediaAssets = await listMediaAssetsByRecord(
    FOOD_PRODUCT_MEDIA_TYPE,
    foodProduct.id,
  );

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "ごはん商品一覧", href: "/food-products" },
          { label: "編集する" },
        ]}
      />

      <h1>{foodProduct.name}を編集する</h1>
      <FoodProductForm
        action={updateFoodProductAction.bind(null, foodProduct.id)}
        foodProduct={foodProduct}
        mediaAssets={mediaAssets.map(toMediaAssetView)}
        mediaLimits={resolveMediaLimits()}
        submitLabel="更新する"
      />
    </main>
  );
}
