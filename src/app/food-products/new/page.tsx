import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { NewFoodProductPage } from "@/presentation/food-products/NewFoodProductPage";

export const meta = pageMeta({ title: "ごはん商品を登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <NewFoodProductPage householdId={householdId} />;
}
