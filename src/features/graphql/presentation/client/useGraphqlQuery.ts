"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { useEffect } from "react";
import { goToLogin, isUnauthenticated } from "./login";
import {
  type GraphqlDocument,
  GraphqlRequestError,
  requestGraphql,
} from "./request";

export type GraphqlQueryResult<Data> =
  | { status: "loading" }
  | { status: "error"; message: string; retry: () => void }
  | {
      status: "success";
      data: Data;
      /** 別のページなどを読んでいて、`data` が前の引数のものか */
      isPrevious: boolean;
    };

type GraphqlQueryOptions = {
  /**
   * 編集画面のように、読んだ値を入力欄の初期値にするときに true にする。前に読んだ値を使わず、
   * 画面を開いたときに読み直した値だけを返す（古い値を編集して、ほかの人の変更を戻さないため）。
   * 開いた後は、入力の途中で値が変わらないよう読み直さない
   */
  forEditing?: boolean;
};

/**
 * GraphQL で画面のデータを読む。読み込み中とエラーは `GraphqlQueryFallback` で表示する。
 * 見つからないときは 404 のページを、ログインが切れているときはログイン画面を出す。
 * サーバーでは読まず（SSR しない）、ブラウザで表示した後に読む
 */
export function useGraphqlQuery<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
  variables: Variables,
  { forEditing = false }: GraphqlQueryOptions = {},
): GraphqlQueryResult<Data> {
  const query = useQuery({
    queryKey: [document.toString(), variables],
    queryFn: ({ signal }) => requestGraphql(document, variables, signal),
    ...(forEditing
      ? { refetchOnReconnect: false, refetchOnMount: "always" as const }
      : { placeholderData: keepPreviousData }),
  });
  const { error } = query;

  const needsLogin = isUnauthenticated(error);
  useEffect(() => {
    if (needsLogin) {
      goToLogin();
    }
  }, [needsLogin]);

  if (error instanceof GraphqlRequestError && error.code === "NOT_FOUND") {
    notFound();
  }
  if (
    needsLogin ||
    query.isPending ||
    (forEditing && !query.isFetchedAfterMount)
  ) {
    return { status: "loading" };
  }
  // 前に読んだものがあれば、読み直しに失敗しても表示を続ける（編集では、古い値を使わない）
  if (error && (forEditing || query.data === undefined)) {
    return {
      status: "error",
      message: error.message,
      retry: () => void query.refetch(),
    };
  }
  return {
    status: "success",
    data: query.data as Data,
    isPrevious: query.isPlaceholderData,
  };
}
