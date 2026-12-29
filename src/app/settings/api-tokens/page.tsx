import { pageMeta } from "@/features/shared/pageMeta";
import { ApiTokensPage } from "@/presentation/api/ApiTokensPage";

export const meta = pageMeta({ title: "APIトークン" });

export default function Page() {
  return <ApiTokensPage />;
}
