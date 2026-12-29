import { LoginView } from "@/presentation/auth/LoginView";
import { useSearchParamsRecord } from "@/presentation/navigation/router";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({
  title: "ログイン画面（Auth0）",
});

/**
 * Auth0 でログインするときのログイン画面（`src/app/login/page.tsx`）の見た目を確認する開発用ページ。
 * 開発サーバーでは Auth0 を設定しないと開発用のログインになるため、同じ中身を Auth0 のボタンで描く。
 * `?error=` でエラーの表示も確かめられる。本番では表示しない（`src/app/dev/layout.tsx`）
 */
export default function LoginPageDevPage() {
  const { error } = useSearchParamsRecord();
  return <LoginView callbackUrl="/" error={error} developmentLogin={false} />;
}
