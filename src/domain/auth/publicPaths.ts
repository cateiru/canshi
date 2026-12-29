/**
 * ログインしていなくても見られる画面（そのパスと、その下のパス）。
 *
 * - ヘルプと、新規登録の前に読む利用規約・プライバシーポリシーは、ログイン前にも読めるようにする
 * - 見た目設定は、端末ごとの cookie に保存するだけでアカウントに関係しないため、ログイン画面の文字の大きさや配色も
 *   ログイン前に変えられるようにする
 * - お知らせのメールの配信停止は、URL のトークンのユーザーをサーバーが確かめる
 *   （`src/features/email-notifications/presentation/unsubscribe.ts`）
 * - `/dev/login-page` は、Auth0 でのログイン画面をログインしていないときの見た目で確かめる開発用ページ
 *   （VRT・ヘルプの画像で撮る）。開発用ページは本番では 404 になる（`src/app/dev/layout.tsx`）
 */
const PUBLIC_PAGE_PATHS = [
  "/login",
  "/offline",
  "/help",
  "/terms",
  "/privacy",
  "/settings/appearance",
  "/unsubscribe",
  "/dev/login-page",
];

/**
 * ログインしていなくても見られる画面か。ほかの画面では、ログインしていなければログイン画面へ移す
 * （`src/features/auth/presentation/ViewerProvider.tsx`）。データの認可は、サーバーが読むたびに行う
 */
export function isPublicPath(pathname: string) {
  return PUBLIC_PAGE_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}
