import type { Metadata } from "next";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { MedicationDosesPage } from "@/features/medications/presentation/MedicationDosesPage";

export const metadata: Metadata = { title: "投薬実績" };

type PageProps = {
  params: Promise<{ catId: string; medicationId: string }>;
  searchParams: Promise<{
    after?: string | string[];
    before?: string | string[];
  }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { catId, medicationId } = await params;
  const page = parseCursorPage(await searchParams);
  return (
    <MedicationDosesPage
      key={medicationId}
      catId={catId}
      medicationId={medicationId}
      page={page}
    />
  );
}
