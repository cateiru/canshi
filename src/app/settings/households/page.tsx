import { HouseholdsPage } from "@/features/households/presentation/HouseholdsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "家の設定" });

export default function Page() {
  return <HouseholdsPage />;
}
