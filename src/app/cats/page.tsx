import { pageMeta } from "@/features/shared/pageMeta";
import { CatsPage } from "@/presentation/cats/CatsPage";

export const meta = pageMeta({ title: "ねこ一覧" });

export default function Page() {
  return <CatsPage />;
}
