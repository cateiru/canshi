import type { Metadata } from "next";
import { parseCursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { HospitalVisitsPage } from "@/features/hospital-visits/presentation/HospitalVisitsPage";
import { NEUTER_CONFIRM_PARAM } from "@/features/hospital-visits/presentation/neuterConfirm";

export const metadata: Metadata = { title: "通院記録" };

type PageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{
    after?: string | string[];
    before?: string | string[];
    [NEUTER_CONFIRM_PARAM]?: string | string[];
  }>;
};

export default async function Page({ params, searchParams }: PageProps) {
  const { catId } = await params;
  const search = await searchParams;
  return (
    <HospitalVisitsPage
      key={catId}
      catId={catId}
      page={parseCursorPage(search)}
      confirmNeuter={search[NEUTER_CONFIRM_PARAM] === "1"}
    />
  );
}
