"use client";

import { useEffect } from "react";
import { CursorPagination } from "@/components/ui";
import { useRouter } from "@/features/navigation/router";
import { RECORD_PAGE_SIZE } from "@/features/shared/pagination";
import type { CursorPage } from "./cursorPage";

type GraphqlPaginationProps = {
  /**
   * 一覧の URL（先頭のページ）。`?ym=2026-12` のような絞り込みを付けてもよい。絞り込みは、`pageInfo` を読んだときのもの
   * （`useGraphqlQuery` の `variables`）にする
   */
  basePath: string;
  /** URL で指定した位置 */
  page: CursorPage;
  /** 読んだページの件数 */
  count: number;
  /** 1 ページの件数。クエリで `first`・`last` を指定しない一覧では省略する */
  pageSize?: number;
  pageInfo: {
    hasNextPage: boolean;
    hasPreviousPage: boolean;
    startCursor: string | null;
    endCursor: string | null;
  };
  /** 別のページを読んでいて、`count`・`pageInfo` が前のページのものか（`useGraphqlQuery`） */
  isPrevious: boolean;
};

/**
 * GraphQL の一覧の「前のページ」「次のページ」。
 *
 * 読んだ後に記録が増減し、指定した位置に記録がなくなったとき（最後のページの 1 件を消したなど）と、
 * 戻った先頭のページが 1 ページ分に足りなくなったときは、先頭のページへ移す
 */
export function GraphqlPagination({
  basePath,
  page,
  count,
  pageSize = RECORD_PAGE_SIZE,
  pageInfo,
  isPrevious,
}: GraphqlPaginationProps) {
  const router = useRouter();
  const isGone = count === 0 && Boolean(page.after ?? page.before);
  const isShortFirstPage =
    Boolean(page.before) && !pageInfo.hasPreviousPage && count < pageSize;
  const goesToFirst = !isPrevious && (isGone || isShortFirstPage);
  useEffect(() => {
    if (goesToFirst) {
      router.replace(basePath);
    }
  }, [goesToFirst, router, basePath]);

  const hrefOf = (position: Record<string, string>) =>
    `${basePath}${basePath.includes("?") ? "&" : "?"}${new URLSearchParams(position)}`;
  const { startCursor, endCursor } = pageInfo;
  return (
    <CursorPagination
      previousHref={
        pageInfo.hasPreviousPage && startCursor
          ? hrefOf({ before: startCursor })
          : undefined
      }
      nextHref={
        pageInfo.hasNextPage && endCursor
          ? hrefOf({ after: endCursor })
          : undefined
      }
    />
  );
}
