import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { AddFoodProductPage } from "@/presentation/food-products/AddFoodProductPage";

export const meta = pageMeta({ title: "ごはん商品を登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <AddFoodProductPage householdId={householdId} />;
}
