"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { GraphqlRequestError } from "./request";

/** 読み直せば成功する見込みのあるエラーの種類 */
const RETRYABLE_CODES = new Set(["NETWORK_ERROR", "INTERNAL_SERVER_ERROR"]);

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) =>
          failureCount < 1 &&
          error instanceof GraphqlRequestError &&
          RETRYABLE_CODES.has(error.code),
        // 画面を開いたときと書き込んだ後にだけ読む。アプリを切り替えるたびには読み直さない
        refetchOnWindowFocus: false,
      },
    },
  });
}

type GraphqlProviderProps = {
  /** ログイン中のユーザーの ID。未ログインなら null */
  userId: string | null;
  children: ReactNode;
};

/**
 * GraphQL で読んだデータを、画面をまたいで持つ。ログアウトや利用者の切り替えで `userId` が変わったら、
 * 前の人のデータが残らないよう、中の画面ごと作り直す（表示中の画面は、読み始めたときの
 * QueryClient を使い続けるため、QueryClient を替えるだけでは足りない）
 */
export function GraphqlProvider({ userId, children }: GraphqlProviderProps) {
  return <UserQueryClient key={userId}>{children}</UserQueryClient>;
}

function UserQueryClient({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
