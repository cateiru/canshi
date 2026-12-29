import { pageMeta } from "@/features/shared/pageMeta";
import { EditHospitalVisitPage } from "@/presentation/hospital-visits/EditHospitalVisitPage";

export const meta = pageMeta({ title: "通院記録を編集する" });

type PageProps = {
  params: { catId: string; hospitalVisitId: string };
};

export default function Page({ params }: PageProps) {
  const { catId, hospitalVisitId } = params;
  return (
    <EditHospitalVisitPage
      key={hospitalVisitId}
      catId={catId}
      hospitalVisitId={hospitalVisitId}
    />
  );
}
