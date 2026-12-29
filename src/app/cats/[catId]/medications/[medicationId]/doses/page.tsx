import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";
import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { MedicationDosesPage } from "@/presentation/medications/MedicationDosesPage";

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
