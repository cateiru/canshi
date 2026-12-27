import { NewHospitalVisitPage } from "@/features/hospital-visits/presentation/NewHospitalVisitPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "通院を記録する" });

type PageProps = {
  params: { catId: string };
};

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <NewHospitalVisitPage key={catId} catId={catId} />;
}
