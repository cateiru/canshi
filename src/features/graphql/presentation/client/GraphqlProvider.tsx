"use client";

import { cacheExchange } from "@urql/exchange-graphcache";
import { retryExchange } from "@urql/exchange-retry";
import { type ReactNode, useState } from "react";
import { Client, fetchExchange, Provider } from "urql";
import { cacheOptions } from "./cache";
import { dedupExchange } from "./dedupExchange";
import { toGraphqlRequestError } from "./request";

/** GraphQL のパス。サーバー側（`../server.ts`）の定義は、サーバーのライブラリごと読み込むため使わない */
const GRAPHQL_PATH = "/api/app/graphql";

/** 読み直せば成功する見込みのあるエラーの種類 */
const RETRYABLE_CODES = new Set(["NETWORK_ERROR", "INTERNAL_SERVER_ERROR"]);

function createClient(): Client {
  return new Client({
    url: GRAPHQL_PATH,
    // サーバーは POST だけを受け付ける。urql の既定では、読み取りを GET で送る
    preferGetMethod: false,
    fetchOptions: { headers: { accept: "application/json" } },
    // 前に読んだものがあればすぐに表示し、画面を開くたびに裏で読み直す
    requestPolicy: "cache-and-network",
    exchanges: [
      cacheExchange(cacheOptions),
      // 1 秒後に 1 回だけ読み直す。書き込みは、二重に保存しないよう繰り返さない
      retryExchange({
        maxNumberAttempts: 2,
        initialDelayMs: 1000,
        randomDelay: false,
        retryIf: (error, operation) =>
          operation.kind === "query" &&
          RETRYABLE_CODES.has(toGraphqlRequestError(error).code),
      }),
      dedupExchange,
      fetchExchange,
    ],
  });
}

type GraphqlProviderProps = {
  /** ログイン中のユーザーの ID。未ログインなら null */
  userId: string | null;
  children: ReactNode;
};

/**
 * GraphQL で読んだデータを、画面をまたいで持つ。ログアウトや利用者の切り替えで `userId` が変わったら、
 * 前の人のデータが残らないよう、キャッシュも中の画面も作り直す
 */
export function GraphqlProvider({ userId, children }: GraphqlProviderProps) {
  return <UserClient key={userId}>{children}</UserClient>;
}

function UserClient({ children }: { children: ReactNode }) {
  const [client] = useState(createClient);
  return <Provider value={client}>{children}</Provider>;
}
