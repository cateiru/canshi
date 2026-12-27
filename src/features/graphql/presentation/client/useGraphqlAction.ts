"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { addToast } from "@/components/ui";
import {
  type GraphqlDocument,
  GraphqlRequestError,
  toToastMessage,
} from "./request";
import { useGraphqlMutation } from "./useGraphqlMutation";

/**
 * ボタンを押すだけの操作（服薬歴に移すなど）を GraphQL で行う関数を返す。`reload` には、操作で変わる画面の
 * `useGraphqlQuery` が返すものを渡す。読み直すまでを操作の途中として扱うため、`useTransition` の中で待つと、
 * 新しい内容が出るまでボタンを押せなくできる。失敗したらトーストで知らせ、false を返す。削除には `useGraphqlDelete` を使う
 */
export function useGraphqlAction<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
  reload: () => Promise<void>,
): (variables: Variables) => Promise<boolean> {
  const router = useRouter();
  const mutate = useGraphqlMutation(document);
  return useCallback(
    async (variables) => {
      let succeeded = false;
      try {
        await mutate(variables);
        succeeded = true;
      } catch (error) {
        if (!(error instanceof GraphqlRequestError)) {
          throw error;
        }
        addToast({ title: toToastMessage(error), color: "error" });
      }
      // 失敗したときも、ほかの人が先に変えていたなら、今の内容を出す
      await reload();
      // 猫のページなど、サーバーで作る画面に古い内容を残さない
      router.refresh();
      return succeeded;
    },
    [mutate, reload, router],
  );
}
