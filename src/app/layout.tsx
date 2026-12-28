import { watchScrollbarWidthScript } from "@canshi/shared/styles/scrollbarWidth";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { Footer, ToastRegionRoot } from "@/components/ui";
import { applyAppearanceScript } from "@/features/appearance/domain/cookies";
import { CookieRenewal } from "@/features/appearance/presentation/CookieRenewal";
import { ViewerProvider } from "@/features/auth/presentation/ViewerProvider";
import { GraphqlProvider } from "@/features/graphql/presentation/client/GraphqlProvider";
import { AppHeader } from "@/features/navigation/AppHeader";
import { NavigationProgress } from "@/features/navigation/NavigationProgress";
import { NavigationTracker } from "@/features/navigation/NavigationTracker";
import { PageTransition } from "@/features/navigation/PageTransition";
import { InstallAppBanner } from "@/features/pwa/InstallAppBanner";
import { ServiceWorkerRegistration } from "@/features/pwa/ServiceWorkerRegistration";
import { TourGuideLoader } from "@/features/tour/presentation/TourGuideLoader";
import "@/styles/globals.css";
import styles from "./layout.module.css";

// アクセス先のドメインから OG 画像などの URL を作るため、静的プリレンダリングできない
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

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    // <head> のスクリプトが見た目設定の data 属性と、style の --scrollbar-width を入れるため、違いは警告しない
    <html lang="ja" suppressHydrationWarning>
      <head>
        {/*
          見た目設定を、最初の描画の前に反映する。@canshi/shared の tokens.css
          （packages/shared/src/styles/tokens.css）が <html> の data 属性で切り替える
        */}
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
        <GraphqlProvider>
          <ViewerProvider>
            <div className={styles.page}>
              <AppHeader />
              <CookieRenewal />
              {/* はじめてログインした直後はウェルカムモーダルを、はじめてガイドの途中は今のステップの案内を出す */}
              <TourGuideLoader />
              {/* 別のページへ移ったときに、ページの中身をクロスフェードする */}
              <PageTransition>
                <div className={styles.content}>{children}</div>
              </PageTransition>
              <Footer />
            </div>
          </ViewerProvider>
        </GraphqlProvider>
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
