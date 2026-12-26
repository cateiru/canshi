/** 未ログインでも 401／ログイン画面へのリダイレクトにしないパス（前方一致） */
const PUBLIC_PATH_PREFIXES = [
  "/login",
  // クローラーに読ませるページを伝える（`src/app/robots.ts`・`sitemap.ts`）。ログイン画面へリダイレクトすると、
  // クローラーはログイン画面の HTML を robots.txt として読み、すべてのページを読んでよいとみなす
  "/robots.txt",
  "/sitemap.xml",
  // PWA のインストール・オフライン表示に必要なもの。ログイン画面へリダイレクトすると
  // manifest やアイコンを取得できずインストールできなくなる
  "/manifest.webmanifest",
  "/sw.js",
  "/offline",
  "/icons/",
  "/images/",
  "/icon.svg",
  "/favicon.ico",
  "/opengraph-image",
];

/**
 * 未ログインでも見られるページ（そのパスと、その下のパス）。ヘルプと、新規登録の前に読む利用規約・
 * プライバシーポリシーは、ログイン前にも読めるようにする。
 * 見た目設定は端末ごとの cookie に保存するだけでアカウントに関係しないため、
 * ログイン画面の文字の大きさや配色もログイン前に変えられるようにする。
 * `/dev/login-page` は、Auth0 でのログイン画面をログインしていないときの見た目で確かめる開発用ページ
 * （VRT・ヘルプの画像で撮る）。開発用ページは本番では 404 になる（`src/app/dev/layout.tsx`）
 */
const PUBLIC_PAGE_PATHS = [
  "/help",
  "/terms",
  "/privacy",
  "/settings/appearance",
  "/dev/login-page",
];

/**
 * middleware ではなく、処理の中で認証するパス（そのパスと、その下のパス）。
 * API（`/api/v1`）の認証は `src/features/api/presentation/app.ts` で、カレンダーの購読 URL
 * （`/calendar`）の認証は `src/features/calendar-feeds/presentation/feedResponse.ts` で、お知らせのメールの
 * 配信停止（`/unsubscribe`）の認証は `src/features/email-notifications/presentation/unsubscribe.ts` で行う。
 * GraphQL（`/api/app/graphql`）は、Cookie を持たないスマホアプリが `Authorization` ヘッダーでセッションの
 * トークンを送るため、`src/features/graphql/presentation/handler.ts` で確かめる。スマホアプリのログイン
 * （`/api/app/login`）は、ログインの途中で使うため、`src/app/api/app/login/token/route.ts` でコードを確かめる。
 * アプリの対応する最低の版（`/api/app/compatibility`）は、誰が読んでもよい
 */
const SELF_AUTH_PATHS = [
  "/api/v1",
  "/api/app/graphql",
  "/api/app/login",
  "/api/app/compatibility",
  "/calendar",
  "/unsubscribe",
];

/** middleware（`src/middleware.ts`）でセッションを確認しないパスかどうか */
export function isPublicPath(pathname: string) {
  return (
    PUBLIC_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    [...PUBLIC_PAGE_PATHS, ...SELF_AUTH_PATHS].some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    )
  );
}
