import { FoodProductArchivePage } from "@/presentation/food-products/FoodProductArchivePage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ごはん商品の保管庫" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <FoodProductArchivePage householdId={householdId} />;
}
