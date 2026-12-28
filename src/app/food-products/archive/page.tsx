import { FoodProductArchivePage } from "@/features/food-products/presentation/FoodProductArchivePage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ごはん商品の保管庫" });

export default function Page() {
  const { householdId } = useSearchParamsRecord();
  return <FoodProductArchivePage householdId={householdId} />;
}
