import type { Metadata } from "next";
import { MedicationsPage } from "@/features/medications/presentation/MedicationsPage";

export const metadata: Metadata = { title: "服薬予定" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <MedicationsPage key={catId} catId={catId} />;
}
