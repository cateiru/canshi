import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { HospitalVisitsPage } from "@/features/hospital-visits/presentation/HospitalVisitsPage";
import { NEUTER_CONFIRM_PARAM } from "@/features/hospital-visits/presentation/neuterConfirm";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "通院記録" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  const search = useSearchParamsRecord();
  return (
    <HospitalVisitsPage
      key={catId}
      catId={catId}
      page={parseCursorPage(search)}
      confirmNeuter={search[NEUTER_CONFIRM_PARAM] === "1"}
    />
  );
}
