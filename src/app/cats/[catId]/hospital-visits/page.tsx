import { parseCursorPage } from "@/presentation/graphql/client/cursorPage";
import { HospitalVisitsPage } from "@/presentation/hospital-visits/HospitalVisitsPage";
import { NEUTER_CONFIRM_PARAM } from "@/presentation/hospital-visits/neuterConfirm";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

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
