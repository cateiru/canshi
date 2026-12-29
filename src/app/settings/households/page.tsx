import { pageMeta } from "@/features/shared/pageMeta";
import { HouseholdsPage } from "@/presentation/households/HouseholdsPage";

export const meta = pageMeta({ title: "家の設定" });

export default function Page() {
  return <HouseholdsPage />;
}
