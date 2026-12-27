"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
} from "react";
import { goToLogin } from "@/features/graphql/presentation/client/login";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { usePathname } from "@/features/navigation/router";
import { isPublicPath } from "../domain/publicPaths";
import {
  LayoutViewerDocument,
  type LayoutViewerQuery,
} from "./viewer.generated";

type ViewerState = {
  /** ログイン中のユーザー。ログインしていないときと、まだわからないときは null */
  viewer: LayoutViewerQuery["viewer"] | null;
  /** ログイン中かどうかを読んでいる途中か */
  isLoading: boolean;
};

const ViewerContext = createContext<ViewerState>({
  viewer: null,
  isLoading: false,
});

/**
 * ログイン中のユーザー。ヘルプ・規約のように、ログインしていなくても見られる画面で、ログイン中だけ出すものを決めるのに使う。
 * ログインの要る画面は、これを待たずに自分のデータを読む（ログインの確認はサーバーが毎回行う）
 */
export function useViewer(): ViewerState {
  return useContext(ViewerContext);
}

/**
 * ログイン中のユーザーを読んで、中の画面へ渡す（レイアウトに置く）。
 *
 * ログインとログアウトはページごと読み直すため、画面が持つデータは、ふつうは 1 人のものになる。別のタブで
 * 利用者が替わったときと、ログアウトした後に「戻る」で前の画面が復元されたときは、ここで気付いてページごと読み直す
 */
export function ViewerProvider({ children }: { children: ReactNode }) {
  // ログイン画面はログインしていないときにだけ開くため、読んでも必ず失敗する
  const pathname = usePathname();
  const isEnabled = pathname !== "/login";
  const query = useGraphqlQuery(
    LayoutViewerDocument,
    {},
    { allowsGuest: true, enabled: isEnabled },
  );
  const { reload } = query;
  const viewer = query.status === "success" ? query.data.viewer : null;
  const isGuest = query.status === "error" && query.code === "UNAUTHENTICATED";

  // ログインの要る画面は、自分のデータを読んだときにもログイン画面へ移すが、設定の一覧のように何も読まない画面もある
  const needsLogin = isGuest && !isPublicPath(pathname);
  const knownUserId = useRef<string>(undefined);
  useEffect(() => {
    if (needsLogin) {
      goToLogin();
      return;
    }
    if (!viewer && !isGuest) {
      return;
    }
    if (knownUserId.current && knownUserId.current !== viewer?.id) {
      window.location.reload();
      return;
    }
    knownUserId.current = viewer?.id;
  }, [viewer, isGuest, needsLogin]);

  useEffect(() => {
    if (!isEnabled) {
      return;
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        reload();
      }
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        reload();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [isEnabled, reload]);

  return (
    <ViewerContext
      value={{ viewer, isLoading: isEnabled && query.status === "loading" }}
    >
      {children}
    </ViewerContext>
  );
}
