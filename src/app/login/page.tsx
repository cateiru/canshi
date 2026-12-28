import { sanitizeCallbackUrl } from "@/features/auth/domain/callbackUrl";
import { LoginPage } from "@/features/auth/presentation/LoginPage";
import { useSearchParamsRecord } from "@/features/navigation/router";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({
  title: "ログイン",
});

export default function LoginRoute() {
  const { callbackUrl, error } = useSearchParamsRecord();
  return (
    <LoginPage callbackUrl={sanitizeCallbackUrl(callbackUrl)} error={error} />
  );
}
