import type { Metadata } from "next";
import { NewFoodProductPage } from "@/features/food-products/presentation/NewFoodProductPage";

export const metadata: Metadata = { title: "ごはん商品を登録する" };

type PageProps = {
  searchParams: Promise<{ householdId?: string | string[] }>;
};

export default async function Page({ searchParams }: PageProps) {
  const { householdId } = await searchParams;
  return <NewFoodProductPage householdId={householdId} />;
}
