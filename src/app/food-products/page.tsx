import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { FoodProductsPage } from "@/presentation/food-products/FoodProductsPage";

export const meta = pageMeta({ title: "ごはん商品一覧" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <FoodProductsPage householdId={householdId} />;
}
