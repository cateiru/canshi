import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { MedicationDosesPage } from "@/presentation/medications/MedicationDosesPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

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
