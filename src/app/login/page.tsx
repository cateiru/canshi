import { sanitizeCallbackUrl } from "@/domain/auth/callbackUrl";
import { LoginPage } from "@/presentation/auth/LoginPage";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({
  title: "ログイン",
});

export default function LoginRoute() {
  const { callbackUrl, error } = useSearchParamsRecord();
  return (
    <LoginPage callbackUrl={sanitizeCallbackUrl(callbackUrl)} error={error} />
  );
}
