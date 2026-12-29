import { parseCatalogSearchParams } from "@/domain/catalog-food-products/search";
import { SearchFoodProductsPage } from "@/presentation/catalog-food-products/SearchFoodProductsPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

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
