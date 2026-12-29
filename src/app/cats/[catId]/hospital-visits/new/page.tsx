import { pageMeta } from "@/features/shared/pageMeta";
import { NewHospitalVisitPage } from "@/presentation/hospital-visits/NewHospitalVisitPage";

export const meta = pageMeta({ title: "通院を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewHospitalVisitPage key={catId} catId={catId} />;
}
