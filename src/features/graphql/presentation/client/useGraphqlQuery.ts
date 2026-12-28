"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { type GraphQLRequest, useClient, useQuery } from "urql";
import { notFound } from "@/features/navigation/router";
import { goToLogin, isUnauthenticated } from "./login";
import {
  type GraphqlDocument,
  toGraphqlRequestError,
  toUrqlRequest,
} from "./request";

export type GraphqlQueryResult<Data, Variables = unknown> = {
  /** 読み直し、終わるまで待つ。失敗しても投げない（表示中のものは残る） */
  reload: () => Promise<void>;
} & (
  | { status: "loading" }
  | {
      status: "error";
      /** エラーの種類（`GraphqlRequestError` の `code`） */
      code: string;
      message: string;
      retry: () => void;
    }
  | {
      status: "success";
      data: Data;
      /** `data` を読んだ引数。`isPrevious` のあいだは前の引数なので、月の見出しなどを `data` に合わせるのに使う */
      variables: Variables;
      /** 別のページなどを読んでいて、`data` が前の引数のものか */
      isPrevious: boolean;
    }
);

type GraphqlQueryOptions = {
  /**
   * 編集画面のように、読んだ値を入力欄の初期値にするときに true にする。前に読んだ値を使わず、
   * 画面を開いたときに読み直した値だけを返す（古い値を編集して、ほかの人の変更を戻さないため）。
   * 開いた後は、入力の途中で値が変わらないよう読み直さない
   */
  forEditing?: boolean;
  /**
   * 見つからなくても 404 のページにせず、`error` にする（読めていたものがあれば、それを残す）。ページの中身ではない、
   * 共通の枠が読むときに true にする
   */
  ignoresNotFound?: boolean;
  /** ログインしていなくてもログイン画面へ移さず、`code` が `UNAUTHENTICATED` の `error` にする（`ViewerProvider`） */
  allowsGuest?: boolean;
  /** false のあいだは読まない（`loading` のままにする）。開いてから読むときは `useGraphqlQueryOnOpen` を使う */
  enabled?: boolean;
};

/**
 * GraphQL で画面のデータを読む。読み込み中とエラーは `GraphqlQueryFallback` で表示する。
 * 見つからないときは 404 のページを、ログインが切れているときはログイン画面を出す。
 * サーバーでは読まず（SSR しない）、ブラウザで表示した後に読む
 */
export function useGraphqlQuery<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
  variables: Variables,
  {
    forEditing = false,
    ignoresNotFound = false,
    allowsGuest = false,
    enabled = true,
  }: GraphqlQueryOptions = {},
): GraphqlQueryResult<Data, Variables> {
  const request = toUrqlRequest(document, variables);
  const { key } = request;
  // 最後に読めたもの。urql は、読み直しに失敗すると前のデータを捨てるため、ここで持つ
  const [latest, setLatest] = useState<{
    key: number;
    data: Data;
    variables: Variables;
  }>();
  const isBrowser = useIsBrowser();
  const [result, execute] = useQuery<Data, Variables & object>({
    query: request.query,
    variables: request.variables,
    requestPolicy: forEditing ? "network-only" : "cache-and-network",
    // urql はサーバーの描画でも通信を始めるため、ブラウザで動き出すまで止める
    pause: !isBrowser || !enabled || (forEditing && latest?.key === key),
  });

  // 引数を変えた直後は、前の引数の結果が残っている
  const isSettled = !result.fetching && result.operation?.key === key;
  const error =
    isSettled && result.error ? toGraphqlRequestError(result.error) : undefined;
  const isReadable = isSettled && !error && !(forEditing && result.stale);
  if (
    isReadable &&
    result.data !== undefined &&
    (latest?.key !== key || latest.data !== result.data)
  ) {
    setLatest({ key, data: result.data, variables });
  }

  const reload = useReload(request, !isSettled || result.stale);

  const isGuest = isUnauthenticated(error);
  const needsLogin = isGuest && !allowsGuest;
  useEffect(() => {
    if (needsLogin) {
      goToLogin();
    }
  }, [needsLogin]);

  if (error?.code === "NOT_FOUND" && !ignoresNotFound) {
    notFound();
  }
  if (needsLogin) {
    return { status: "loading", reload };
  }
  // 前に読んだものがあれば、読み直しに失敗しても表示を続ける
  if (latest?.key === key && !isGuest) {
    return { status: "success", ...latest, isPrevious: false, reload };
  }
  if (error) {
    return {
      status: "error",
      code: error.code,
      message: error.message,
      retry: () => execute({ requestPolicy: "network-only" }),
      reload,
    };
  }
  if (latest && !forEditing) {
    return { status: "success", ...latest, isPrevious: true, reload };
  }
  return { status: "loading", reload };
}

const subscribeNothing = () => () => {};

/** ブラウザで動いているか。サーバーの描画と、それを引き継ぐ最初の描画では false */
function useIsBrowser(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

function useReload(request: GraphQLRequest, isLoading: boolean) {
  const client = useClient();
  const latest = useRef({ request, isLoading });
  useEffect(() => {
    latest.current = { request, isLoading };
  });
  return useCallback(async () => {
    const { request, isLoading } = latest.current;
    const read = () =>
      client
        .executeQuery(request, { requestPolicy: "network-only" })
        .toPromise();
    // 読み込みの途中なら、urql は新しく読まずにその結果を返す。呼ばれる前の内容かもしれないため、終わってから読む
    if (isLoading) {
      await read();
    }
    await read();
  }, [client]);
}
