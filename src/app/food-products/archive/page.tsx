import type { Metadata } from "next";
import { FoodProductArchivePage } from "@/features/food-products/presentation/FoodProductArchivePage";

export const metadata: Metadata = { title: "ごはん商品の保管庫" };

type PageProps = {
  searchParams: Promise<{ householdId?: string | string[] }>;
};

export default async function Page({ searchParams }: PageProps) {
  const { householdId } = await searchParams;
  return <FoodProductArchivePage householdId={householdId} />;
}
