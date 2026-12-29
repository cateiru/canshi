import { parseCatalogSearchParams } from "@/domain/catalog-food-products/search";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { SearchFoodProductsPage } from "@/presentation/catalog-food-products/SearchFoodProductsPage";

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
