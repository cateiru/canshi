import { parseCatalogSearchParams } from "@/features/catalog-food-products/domain/search";
import { SearchFoodProductsPage } from "@/features/catalog-food-products/presentation/SearchFoodProductsPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "共通のごはん商品から探す" });

export default function Page() {
  const params = useSearchParamsRecord();
  return (
    <SearchFoodProductsPage
      criteria={parseCatalogSearchParams(params)}
      householdId={params.householdId}
    />
  );
}
