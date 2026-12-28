import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { MedicationDosesPage } from "@/features/medications/presentation/MedicationDosesPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "投薬実績" });

type PageProps = {
  params: { catId: string; medicationId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, medicationId } = params;
  const page = parseCursorPage(useSearchParamsRecord());
  return (
    <MedicationDosesPage
      key={medicationId}
      catId={catId}
      medicationId={medicationId}
      page={page}
    />
  );
}
