"use client";

import { type ReactNode, useCallback, useState } from "react";
import { GraphqlQueryFallback } from "./GraphqlQueryFallback";
import type { GraphqlDocument } from "./request";
import { useGraphqlQuery } from "./useGraphqlQuery";

/**
 * 折りたたんだグラフのように、開くまで要らないデータを、開いてから読む。`onOpen` は `Collapsible` に渡す。
 * 一覧とは別に読むため、読めなくても一覧は表示できる
 */
export function useGraphqlQueryOnOpen<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
  variables: Variables,
): {
  data: Data | undefined;
  /** `data` を読んだ引数。引数を変えて読み直しているあいだは、前の引数のまま */
  variables: Variables;
  onOpen: () => void;
  /** 開くまでと、読んでいるあいだ・読めなかったときに、中身の代わりに出すもの */
  fallback: ReactNode;
} {
  const [enabled, setEnabled] = useState(false);
  const query = useGraphqlQuery(document, variables, { enabled });
  const onOpen = useCallback(() => setEnabled(true), []);
  if (query.status === "success") {
    return {
      data: query.data,
      variables: query.variables,
      onOpen,
      fallback: null,
    };
  }
  return {
    data: undefined,
    variables,
    onOpen,
    // 閉じている中身も DOM にあるため、開くまでは「読み込み中」（`aria-busy`）と伝えない。
    // null にすると、使う側がデータのないグラフを描き始めてしまう
    fallback: enabled ? (
      <GraphqlQueryFallback query={query} />
    ) : (
      <span hidden />
    ),
  };
}
