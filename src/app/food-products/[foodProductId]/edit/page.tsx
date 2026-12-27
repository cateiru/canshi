import type { Metadata } from "next";
import { EditFoodProductPage } from "@/features/food-products/presentation/EditFoodProductPage";

export const metadata: Metadata = { title: "ごはん商品を編集する" };

type PageProps = {
  params: Promise<{ foodProductId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { foodProductId } = await params;
  return (
    <EditFoodProductPage key={foodProductId} foodProductId={foodProductId} />
  );
}
