import type { Metadata } from "next";
import { EditHospitalVisitPage } from "@/features/hospital-visits/presentation/EditHospitalVisitPage";

export const metadata: Metadata = { title: "通院記録を編集する" };

type PageProps = {
  params: Promise<{ catId: string; hospitalVisitId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId, hospitalVisitId } = await params;
  return (
    <EditHospitalVisitPage
      key={hospitalVisitId}
      catId={catId}
      hospitalVisitId={hospitalVisitId}
    />
  );
}
