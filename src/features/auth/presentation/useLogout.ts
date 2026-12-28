"use client";

import { type FormEvent, useState } from "react";
import { addToast } from "@/components/ui";
import {
  GraphqlRequestError,
  toToastMessage,
} from "@/features/graphql/presentation/client/request";

/**
 * この端末をログアウトするフォームの送信。`logout` が返した URL（ログインに使ったサービスからもログアウトする URL か、
 * ログイン画面）へ移る。失敗したらトーストで知らせ、画面に残る
 */
export function useLogout(
  logout: () => Promise<{ redirectTo: string | null }>,
) {
  const [isPending, setIsPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsPending(true);
    try {
      const { redirectTo } = await logout();
      // 読んだデータを残さないよう、ページごと移る。移り終わるまでは処理中のままにする
      window.location.assign(redirectTo ?? "/login");
    } catch (error) {
      if (!(error instanceof GraphqlRequestError)) {
        throw error;
      }
      setIsPending(false);
      addToast({ title: toToastMessage(error), color: "error" });
    }
  };

  return { isPending, handleSubmit };
}
