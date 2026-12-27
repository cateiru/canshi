import { NewFoodProductPage } from "@/features/food-products/presentation/NewFoodProductPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはん商品を登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <NewFoodProductPage householdId={householdId} />;
}
