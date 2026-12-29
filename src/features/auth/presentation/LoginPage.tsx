import { useEffect, useState } from "react";
import {
  LOGIN_OPTIONS_PATH,
  type LoginOptions,
} from "@/domain/auth/loginOptions";
import { LoginView } from "./LoginView";

type LoginPageProps = {
  /** ログイン後に戻るアプリ内のパス（`sanitizeCallbackUrl` 済み） */
  callbackUrl: string;
  /** `/login?error=` の値（`src/domain/auth/loginError.ts`） */
  error?: string | string[];
};

/**
 * ログイン画面。本番で使う Auth0 でのログインのボタンは、何も待たずに出す。開発用のログインを使う環境と、
 * もうログインしているときは、読み終わってから切り替える（読めなければ、ボタンを出したままにする）
 */
export function LoginPage({ callbackUrl, error }: LoginPageProps) {
  const [developmentLogin, setDevelopmentLogin] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(LOGIN_OPTIONS_PATH, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          return;
        }
        const options: LoginOptions = await response.json();
        if (options.isLoggedIn) {
          // ほかのログインと同じく、ページごと読み直して移る
          window.location.replace(callbackUrl);
          return;
        }
        setDevelopmentLogin(options.developmentLogin);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [callbackUrl]);

  return (
    <LoginView
      callbackUrl={callbackUrl}
      error={error}
      developmentLogin={developmentLogin}
    />
  );
}
