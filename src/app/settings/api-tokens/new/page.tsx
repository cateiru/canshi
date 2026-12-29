import { NewApiTokenPage } from "@/presentation/api/NewApiTokenPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "APIトークンを発行する" });

export default function Page() {
  return <NewApiTokenPage />;
}
