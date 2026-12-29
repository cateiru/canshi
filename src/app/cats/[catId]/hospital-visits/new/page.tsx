import { NewHospitalVisitPage } from "@/presentation/hospital-visits/NewHospitalVisitPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "通院を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewHospitalVisitPage key={catId} catId={catId} />;
}
