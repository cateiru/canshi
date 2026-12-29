import { FoodProductsPage } from "@/presentation/food-products/FoodProductsPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはん商品一覧" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <FoodProductsPage householdId={householdId} />;
}
