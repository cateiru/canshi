import { pageMeta } from "@/features/shared/pageMeta";
import { NewApiTokenPage } from "@/presentation/api/NewApiTokenPage";

export const meta = pageMeta({ title: "APIトークンを発行する" });

export default function Page() {
  return <NewApiTokenPage />;
}
