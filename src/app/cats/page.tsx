import { CatsPage } from "@/features/cats/presentation/CatsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "ねこ一覧" });

export default function Page() {
  return <CatsPage />;
}
