import { Alert, Button, FormField } from "@/components/ui";
import { withCallbackUrl } from "@/domain/auth/callbackUrl";
import { LOGIN_ERROR } from "@/domain/auth/loginError";
import {
  DEVELOPMENT_LOGIN_EMAIL,
  DEVELOPMENT_LOGIN_PATH,
} from "@/domain/auth/loginOptions";
import { PRIVACY_PATH, TERMS_PATH } from "@/presentation/legal/constants";
import { Link } from "@/presentation/navigation/Link";
import styles from "./LoginView.module.css";

type LoginViewProps = {
  /** ログイン後に戻るアプリ内のパス（`sanitizeCallbackUrl` 済み） */
  callbackUrl: string;
  /** `/login?error=` の値（`src/domain/auth/loginError.ts`） */
  error?: string | string[];
  /** 開発用のログイン（メールアドレスの入力だけ）を出すか。false なら Auth0 でのログインのボタンを出す */
  developmentLogin: boolean;
};

/**
 * ログイン画面の中身。`/login` と、開発環境でも Auth0 でのログインのボタンを確かめるための
 * 開発用ページ（`/dev/login-page`。VRT で撮る）で使う
 */
export function LoginView({
  callbackUrl,
  error,
  developmentLogin,
}: LoginViewProps) {
  return (
    <main className={styles.main}>
      <section className={styles.welcome}>
        <img
          src="/icons/icon.svg"
          className={styles.logo}
          width={64}
          height={64}
          alt=""
        />
        <h1 className={styles.brand}>CANSHI</h1>
        <p className={styles.description}>
          記録を見るにはログインしてください。
        </p>
        {error === LOGIN_ERROR.unverifiedEmail ? (
          <Alert color="warning" className={styles.alert}>
            メールアドレスの確認が済んでいないため、ログインできませんでした。もう一度ログインしてください。
          </Alert>
        ) : error ? (
          <Alert color="error" className={styles.alert}>
            ログインできませんでした。もう一度お試しください。
          </Alert>
        ) : null}
        {developmentLogin ? (
          // 開発環境と Worker Previews（`DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN`）では
          // Auth0 を通さず、メールアドレスだけでログインする
          <form
            action={DEVELOPMENT_LOGIN_PATH}
            method="post"
            className={styles.form}
          >
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <FormField
              label="メールアドレス（開発用）"
              className={styles.field}
              name="email"
              type="email"
              defaultValue={DEVELOPMENT_LOGIN_EMAIL}
              isRequired
            />
            <Button type="submit" variant="primary" className={styles.button}>
              ログイン
            </Button>
          </form>
        ) : (
          <div className={styles.methods}>
            <p className={styles.methodsDescription}>
              メールに届くコードでログインします。はじめての方も、同じ手順で登録できます。
            </p>
            <form action="/login/start" method="get" className={styles.form}>
              <input type="hidden" name="callbackUrl" value={callbackUrl} />
              <Button
                type="submit"
                variant="primary"
                className={styles.methodButton}
              >
                ログイン・新規登録
              </Button>
            </form>
          </div>
        )}
        <p className={styles.agreement}>
          ログイン・新規登録すると、
          {/* 見た目設定と同じく、利用規約・プライバシーポリシーからログイン画面へ戻っても遷移先を失わないようにする */}
          <Link
            href={withCallbackUrl(TERMS_PATH, callbackUrl)}
            className={styles.termsLink}
          >
            利用規約
          </Link>
          と
          <Link
            href={withCallbackUrl(PRIVACY_PATH, callbackUrl)}
            className={styles.termsLink}
          >
            プライバシーポリシー
          </Link>
          に同意したものとみなします。
        </p>
        {/* 見た目設定はアカウントに関係しないため、ログイン前でも変えられる。
            見た目設定からログイン画面へ戻ってもログイン後の遷移先を失わないよう、callbackUrl を引き継ぐ */}
        <Link
          href={withCallbackUrl("/settings/appearance", callbackUrl)}
          className={styles.appearanceLink}
        >
          見た目設定（文字の大きさ・配色）
        </Link>
      </section>
    </main>
  );
}
