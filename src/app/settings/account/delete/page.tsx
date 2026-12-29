import { DeleteAccountPage } from "@/presentation/account-deletion/DeleteAccountPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "アカウントを削除" });

export default function Page() {
  return <DeleteAccountPage />;
}
