import { HouseholdsPage } from "@/presentation/households/HouseholdsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "家の設定" });

export default function Page() {
  return <HouseholdsPage />;
}
