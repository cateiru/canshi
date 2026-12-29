import { AddFoodProductPage } from "@/presentation/food-products/AddFoodProductPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはん商品を登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <AddFoodProductPage householdId={householdId} />;
}
