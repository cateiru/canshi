import { watchScrollbarWidthScript } from "@canshi/shared/styles/scrollbarWidth";
import type { ReactNode } from "react";
import type { MetaFunction } from "react-router";
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useMatches,
} from "react-router";
import { Footer, ToastRegionRoot } from "@/components/ui";
import { applyAppearanceScript } from "@/features/appearance/domain/cookies";
import { CookieRenewal } from "@/features/appearance/presentation/CookieRenewal";
import { ViewerProvider } from "@/features/auth/presentation/ViewerProvider";
import { GraphqlProvider } from "@/features/graphql/presentation/client/GraphqlProvider";
import { AppHeader } from "@/features/navigation/AppHeader";
import { NavigationProgress } from "@/features/navigation/NavigationProgress";
import { NavigationTracker } from "@/features/navigation/NavigationTracker";
import { PageTransition } from "@/features/navigation/PageTransition";
import { RouteAnnouncer } from "@/features/navigation/RouteAnnouncer";
import { InstallAppBanner } from "@/features/pwa/InstallAppBanner";
import { ServiceWorkerRegistration } from "@/features/pwa/ServiceWorkerRegistration";
import { AppErrorBoundary } from "@/features/shared/ErrorView/AppErrorBoundary";
import { SITE_ORIGIN } from "@/features/shared/siteOrigin";
import { TourGuideLoader } from "@/features/tour/presentation/TourGuideLoader";
import "@/styles/globals.css";
import styles from "./layout.module.css";
import openGraphImageAlt from "./opengraph-image.alt.txt?raw";
import openGraphImage from "./opengraph-image.png";

const DESCRIPTION = "愛猫の記録アプリ";

/** title のないページ（`pageMeta` を使わないもの）の title */
export const meta: MetaFunction = () => [{ title: "CANSHI" }];

/**
 * すべてのページの HTML の枠。ビルドのときに描いて HTML のファイルにする（`react-router.config.ts`）。
 *
 * ヘルプ・規約のほかのページは、どの URL でも同じ HTML（`HydrateFallback` を入れたもの）を返し、ページの中身は
 * ブラウザで描く。そのため、ここで URL やログインの状態によって表示を変えるときは、動き出してから変える
 * （`useIsHydrated`）。最初の描画が HTML と違うと、React がページを作り直し、見た目設定も外れてしまう
 */
export function Layout({ children }: { children: ReactNode }) {
  const isScriptless = useMatches().some(
    ({ handle }) => (handle as PageHandle | undefined)?.isScriptless,
  );

  return (
    // <head> のスクリプトが見た目設定の data 属性と、style の --scrollbar-width を入れるため、違いは警告しない
    <html lang="ja" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/*
          見た目設定を、最初の描画の前に反映する。@canshi/shared の tokens.css
          （packages/shared/src/styles/tokens.css）が <html> の data 属性で切り替える
        */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: 自前の固定の文字列で、利用者の入力を含まない
          dangerouslySetInnerHTML={{ __html: applyAppearanceScript }}
        />
        <Meta />
        <meta name="description" content={DESCRIPTION} />
        <meta name="theme-color" content="#ec995a" />
        <meta property="og:title" content="CANSHI" />
        <meta property="og:description" content={DESCRIPTION} />
        <meta property="og:site_name" content="CANSHI" />
        <meta property="og:locale" content="ja_JP" />
        <meta property="og:type" content="website" />
        <meta property="og:image" content={`${SITE_ORIGIN}${openGraphImage}`} />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={openGraphImageAlt.trim()} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="mobile-web-app-capable" content="yes" />
        {/* 古い iOS の Safari は、`mobile-web-app-capable` を認識しない */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="CANSHI" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" href="/favicon.ico" sizes="48x48" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" sizes="any" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <Links />
        {/* スクロールバーの分だけページの中身を広げる幅（layout.module.css の .page）を、最初の描画の前に測る。
            CSS の scrollbar-gutter が効いてから測るため、<Links /> より後に置く */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: 自前の固定の文字列で、利用者の入力を含まない
          dangerouslySetInnerHTML={{ __html: watchScrollbarWidthScript }}
        />
      </head>
      <body>
        <AppErrorBoundary>
          <div className={styles.statusBarEdge} aria-hidden="true" />
          <NavigationProgress />
          <GraphqlProvider>
            <ViewerProvider>
              <div className={styles.page}>
                <AppHeader isScriptless={isScriptless} />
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
          <NavigationTracker />
          <RouteAnnouncer />
        </AppErrorBoundary>
        {isScriptless ? null : (
          <>
            <ScrollRestoration />
            <Scripts />
          </>
        )}
      </body>
    </html>
  );
}

/** ページの `handle` で指定できるもの */
export type PageHandle = {
  /**
   * JavaScript を読み込まない HTML にする。オフラインのとき、Service Worker がほかのページの URL で返すページで使う
   * （読み込むと、URL のページを描こうとしてしまう）
   */
  isScriptless?: boolean;
};

/** ページの中身を描き始めるまでの表示。すぐに終わることが多いため、読み上げにだけ伝える */
export function HydrateFallback() {
  return (
    <p className={styles.loading} role="status" aria-busy="true">
      読み込んでいます
    </p>
  );
}

export default function App() {
  return <Outlet />;
}
