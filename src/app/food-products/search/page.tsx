import type { Metadata } from "next";
import { parseCatalogSearchParams } from "@/features/catalog-food-products/domain/search";
import { SearchFoodProductsPage } from "@/features/catalog-food-products/presentation/SearchFoodProductsPage";

export const metadata: Metadata = { title: "共通のごはん商品から探す" };

type PageProps = {
  // 検索条件（`parseCatalogSearchParams`）と、追加先の家（`householdId`）
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ searchParams }: PageProps) {
  const params = await searchParams;
  return (
    <SearchFoodProductsPage
      criteria={parseCatalogSearchParams(params)}
      householdId={params.householdId}
    />
  );
}
