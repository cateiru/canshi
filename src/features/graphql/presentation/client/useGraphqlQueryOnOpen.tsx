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
  onOpen: () => void;
  /** 読んでいるあいだと、読めなかったときに、中身の代わりに出すもの */
  fallback: ReactNode;
} {
  const [enabled, setEnabled] = useState(false);
  const query = useGraphqlQuery(document, variables, { enabled });
  const onOpen = useCallback(() => setEnabled(true), []);
  return query.status === "success"
    ? { data: query.data, onOpen, fallback: null }
    : {
        data: undefined,
        onOpen,
        fallback: <GraphqlQueryFallback query={query} />,
      };
}
