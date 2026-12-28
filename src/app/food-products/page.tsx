import { FoodProductsPage } from "@/features/food-products/presentation/FoodProductsPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはん商品一覧" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <FoodProductsPage householdId={householdId} />;
}
