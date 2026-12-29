import { NewFoodProductPage } from "@/presentation/food-products/NewFoodProductPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはん商品を登録する" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <NewFoodProductPage householdId={householdId} />;
}
