import { ApiTokensPage } from "@/features/api/presentation/ApiTokensPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "APIトークン" });

export default function Page() {
  return <ApiTokensPage />;
}
