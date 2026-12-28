import { NewApiTokenPage } from "@/features/api/presentation/NewApiTokenPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "APIトークンを発行する" });

export default function Page() {
  return <NewApiTokenPage />;
}
