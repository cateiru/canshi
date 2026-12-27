"use client";

import { useCallback } from "react";
import { useClient } from "urql";
import {
  type GraphqlDocument,
  toGraphqlRequestError,
  toUrqlRequest,
} from "./request";

/**
 * 保存の前に確かめるときのように、押したときに 1 回だけ読む関数を返す。いつもサーバーから読み、
 * 失敗したら `GraphqlRequestError` を投げる。画面に出すデータは `useGraphqlQuery` で読む
 */
export function useGraphqlFetch<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
): (variables: Variables) => Promise<Data> {
  const client = useClient();
  return useCallback(
    async (variables) => {
      const { data, error } = await client
        .executeQuery(toUrqlRequest(document, variables), {
          requestPolicy: "network-only",
        })
        .toPromise();
      if (error) {
        throw toGraphqlRequestError(error);
      }
      return data as Data;
    },
    [document, client],
  );
}
