import { CatsPage } from "@/presentation/cats/CatsPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "ねこ一覧" });

export default function Page() {
  return <CatsPage />;
}
