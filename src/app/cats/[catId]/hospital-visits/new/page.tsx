import type { Metadata } from "next";
import { NewHospitalVisitPage } from "@/features/hospital-visits/presentation/NewHospitalVisitPage";

export const metadata: Metadata = { title: "通院を記録する" };

type PageProps = {
  params: Promise<{ catId: string }>;
};

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <NewHospitalVisitPage key={catId} catId={catId} />;
}
