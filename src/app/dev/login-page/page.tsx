import type { Metadata } from "next";
import { LoginView } from "@/features/auth/presentation/LoginView";

export const metadata: Metadata = {
  title: "ログイン画面（Auth0）",
};

type LoginPageDevPageProps = {
  searchParams: Promise<{ error?: string | string[] }>;
};

/**
 * Auth0 でログインするときのログイン画面（`src/app/login/page.tsx`）の見た目を確認する開発用ページ。
 * `next dev` では Auth0 を設定しないと開発用のログインになるため、同じ中身を Auth0 のボタンで描く。
 * `?error=` でエラーの表示も確かめられる。本番では表示しない（`src/app/dev/layout.tsx`）
 */
export default async function LoginPageDevPage({
  searchParams,
}: LoginPageDevPageProps) {
  const { error } = await searchParams;
  return <LoginView callbackUrl="/" error={error} developmentLogin={false} />;
}
