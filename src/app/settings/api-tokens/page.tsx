import { ApiTokensPage } from "@/presentation/api/ApiTokensPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "APIトークン" });

export default function Page() {
  return <ApiTokensPage />;
}
