import type { Metadata } from "next";
import { FoodProductsPage } from "@/features/food-products/presentation/FoodProductsPage";

export const metadata: Metadata = { title: "ごはん商品一覧" };

type PageProps = {
  searchParams: Promise<{ householdId?: string | string[] }>;
};

export default async function Page({ searchParams }: PageProps) {
  const { householdId } = await searchParams;
  return <FoodProductsPage householdId={householdId} />;
}
