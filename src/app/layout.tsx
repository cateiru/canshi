import { watchScrollbarWidthScript } from "@canshi/shared/styles/scrollbarWidth";
import { SettingsIcon } from "@canshi/shared/ui/RecordIcons";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { Footer, IconButtonLink, ToastRegionRoot } from "@/components/ui";
import { applyAppearanceScript } from "@/features/appearance/domain/cookies";
import { getAppearance } from "@/features/appearance/infrastructure/queries";
import { getCurrentUser } from "@/features/auth/presentation/session";
import { GraphqlProvider } from "@/features/graphql/presentation/client/GraphqlProvider";
import { NavigationProgress } from "@/features/navigation/NavigationProgress";
import { NavigationTracker } from "@/features/navigation/NavigationTracker";
import { PageTransition } from "@/features/navigation/PageTransition";
import { NotificationBadge } from "@/features/notifications/presentation/NotificationBadge";
import { InstallAppBanner } from "@/features/pwa/InstallAppBanner";
import { ServiceWorkerRegistration } from "@/features/pwa/ServiceWorkerRegistration";
import { TourGuideLoader } from "@/features/tour/presentation/TourGuideLoader";
import "@/styles/globals.css";
import styles from "./layout.module.css";

// NotificationBadge が getCloudflareContext() を使うため静的プリレンダリングできない
export const dynamic = "force-dynamic";

const metadata: Metadata = {
  // 各ページは `title: "ページ名"` だけを書き、ここで「ページ名 | CANSHI」にする
  title: {
    default: "CANSHI",
    template: "%s | CANSHI",
  },
  description: "愛猫の記録アプリ",
  openGraph: {
    title: "CANSHI",
    description: "愛猫の記録アプリ",
    siteName: "CANSHI",
    locale: "ja_JP",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
  },
  appleWebApp: {
    capable: true,
    title: "CANSHI",
    statusBarStyle: "default",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  other: {
    // Next.js の appleWebApp は `mobile-web-app-capable` のみを出力するが、
    // 古い iOS Safari は `apple-mobile-web-app-capable` のみを認識するため明示的に追加する
    "apple-mobile-web-app-capable": "yes",
  },
};

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host") ??
    requestHeaders.get("host") ??
    "localhost:3000";
  const protocol =
    requestHeaders.get("x-forwarded-proto") === "http" ? "http" : "https";

  return {
    ...metadata,
    // 固定の公開 URL を持たず、アクセス先のドメインで OG 画像の URL を解決する。
    metadataBase: new URL(`${protocol}://${host}`),
  };
}

export const viewport: Viewport = {
  themeColor: "#ec995a",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // 見た目設定は @canshi/shared の tokens.css（packages/shared/src/styles/tokens.css）が <html> の data 属性で切り替える
  const [{ theme, accent, contrast, fontSize }, user] = await Promise.all([
    getAppearance(),
    getCurrentUser(),
  ]);

  return (
    // <head> のスクリプトが見た目設定の data 属性と、style の --scrollbar-width を入れるため、違いは警告しない
    <html
      lang="ja"
      data-theme={theme}
      data-accent={accent}
      data-contrast={contrast}
      data-font-size={fontSize}
      suppressHydrationWarning
    >
      <head>
        {/* 見た目設定を、サーバーが data 属性を付けていない HTML でも、最初の描画の前に反映する */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: 自前の固定の文字列で、利用者の入力を含まない
          dangerouslySetInnerHTML={{ __html: applyAppearanceScript }}
        />
        {/* スクロールバーの分だけページの中身を広げる幅（layout.module.css の .page）を、最初の描画の前に測る */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: 自前の固定の文字列で、利用者の入力を含まない
          dangerouslySetInnerHTML={{ __html: watchScrollbarWidthScript }}
        />
      </head>
      <body>
        <div className={styles.statusBarEdge} aria-hidden="true" />
        <NavigationProgress />
        <div className={styles.page}>
          <header className={styles.header}>
            {/* 未ログイン（`/login`）では通知・設定へのリンクを出さない */}
            {user ? (
              <>
                <NotificationBadge
                  userId={user.id}
                  className={styles.iconLink}
                />
                <IconButtonLink
                  href="/settings"
                  icon={SettingsIcon}
                  className={styles.iconLink}
                  aria-label="設定"
                  title="設定"
                />
              </>
            ) : null}
          </header>
          {/* はじめてログインした直後はウェルカムモーダルを、はじめてガイドの途中は今のステップの案内を出す */}
          {user ? <TourGuideLoader /> : null}
          {/* 別のページへ移ったときに、ページの中身をクロスフェードする */}
          <PageTransition>
            <div className={styles.content}>
              <GraphqlProvider userId={user?.id ?? null}>
                {children}
              </GraphqlProvider>
            </div>
          </PageTransition>
          <Footer />
        </div>
        {/* ホーム画面から開いていないときに、画面の下に追加を勧める */}
        <InstallAppBanner />
        <ToastRegionRoot />
        <ServiceWorkerRegistration />
        <Suspense fallback={null}>
          <NavigationTracker />
        </Suspense>
      </body>
    </html>
  );
}
