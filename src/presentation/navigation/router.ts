import { useMemo } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router";
import { useIsHydrated } from "@/presentation/shared/useIsHydrated";
import { NotFoundError } from "./NotFoundError";
import { trimTrailingSlash } from "./pathname";
import { type NavigateOptions, useAppNavigate } from "./useAppNavigate";

// 画面から使う、ルーターの機能をまとめる。画面と共通の部品は、`react-router` を直接使わず、ここから import する
// （Biome で禁止している）。リンクは `./Link` に分けている（テストでこのファイルだけを置き換えても、リンクは動くようにするため）

/** 今開いているページの、クエリを除いたパス。末尾の `/` は除く */
export function usePathname(): string {
  return trimTrailingSlash(useLocation().pathname);
}

/** 今のページに、戻る・進む（ページを読み込んだ直後を含む）で着いたか */
export function useIsPopNavigation(): boolean {
  return useNavigationType() === "POP";
}

/**
 * 今の URL のクエリ。先に描いておいた HTML（ヘルプ・規約）にはクエリがわからないため、ブラウザで動き出すまでは空にする。
 * 動き出したときの描画が HTML と違うと、React がページを作り直してしまう
 */
export function useSearchParams(): URLSearchParams {
  const { search } = useLocation();
  const isHydrated = useIsHydrated();
  return useMemo(
    () => new URLSearchParams(isHydrated ? search : ""),
    [search, isHydrated],
  );
}

/** ページのクエリを、項目の名前ごとの値にする。同じ名前の項目がいくつもあるときは配列にする */
export function useSearchParamsRecord(): Record<
  string,
  string | string[] | undefined
> {
  const searchParams = useSearchParams();
  return useMemo(
    () =>
      Object.fromEntries(
        [...new Set(searchParams.keys())].map((key) => {
          const values = searchParams.getAll(key);
          return [key, values.length > 1 ? values : values[0]];
        }),
      ),
    [searchParams],
  );
}

/** ボタンを押した後などに、ページを移る */
export function useRouter() {
  const appNavigate = useAppNavigate();
  const navigate = useNavigate();
  return useMemo(
    () => ({
      push: (href: string, options?: Pick<NavigateOptions, "scroll">) =>
        appNavigate(href, { ...options }),
      replace: (
        href: string,
        options?: Pick<NavigateOptions, "scroll" | "isAnimated">,
      ) => appNavigate(href, { ...options, replace: true }),
      back: () => {
        navigate(-1);
      },
    }),
    [appNavigate, navigate],
  );
}

/** ページが見つからないときの表示（`src/app/PageBoundary.tsx`）にする。描画の途中で呼ぶ */
export function notFound(): never {
  throw new NotFoundError();
}
