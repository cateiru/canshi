import { EditFoodProductPage } from "@/features/food-products/presentation/EditFoodProductPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはん商品を編集する" });

type PageProps = {
  params: { foodProductId: string };
};

export default function Page({ params }: PageProps) {
  const { foodProductId } = params;
  return (
    <EditFoodProductPage key={foodProductId} foodProductId={foodProductId} />
  );
}
