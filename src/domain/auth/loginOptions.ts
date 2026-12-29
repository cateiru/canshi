/** ログイン画面と開発用ページが、開いたときに読む値（`LoginOptions`）のパス */
export const LOGIN_OPTIONS_PATH = "/api/login/options";

/** 開発用のログイン（`src/features/auth/infrastructure/developmentLogin.ts`）のフォームの送信先。本番では 404 になる */
export const DEVELOPMENT_LOGIN_PATH = "/login/development";

/** 開発用のログインのメールアドレスの初期値。e2e・VRT（`e2e/app/auth.setup.ts`）もこれでログインする */
export const DEVELOPMENT_LOGIN_EMAIL = "e2e@example.com";

/** 画面の HTML は誰がどの環境で開いても同じにするため、環境とログインの状態で変わるものはブラウザで読む */
export type LoginOptions = {
  /** Auth0 の代わりに、開発用のログイン（メールアドレスの入力だけ）を出すか */
  developmentLogin: boolean;
  /** もうログインしているか。ログインしていれば、ログイン後の遷移先へ移る */
  isLoggedIn: boolean;
  /** 開発用のページ（`/dev/*`）を出すか */
  devPages: boolean;
};
