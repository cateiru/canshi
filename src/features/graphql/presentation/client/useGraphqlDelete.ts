"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { addToast } from "@/components/ui";
import type { SubmitRedirect } from "@/features/navigation/types";
import {
  type GraphqlDocument,
  GraphqlRequestError,
  toToastMessage,
} from "./request";
import { useGraphqlMutation } from "./useGraphqlMutation";

/**
 * 一覧の `DeleteRecordButton` から、GraphQL で削除する関数を返す。`reload` には、表示中の一覧の
 * `useGraphqlQuery` が返すものを渡す。失敗したらトーストで知らせる。
 * ほかの人がすでに削除していたときは、削除できたのと同じに扱う
 */
export function useGraphqlDelete<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
  reload: () => Promise<void>,
): (variables: Variables) => Promise<void> {
  const router = useRouter();
  const mutate = useGraphqlMutation(document);
  return useCallback(
    async (variables) => {
      try {
        await mutate(variables);
        // 一覧からはもう消えている（`cache.ts`）ため、件数などの読み直しは待たない
        void reload();
      } catch (error) {
        if (!(error instanceof GraphqlRequestError)) {
          throw error;
        }
        if (error.code !== "NOT_FOUND") {
          addToast({ title: toToastMessage(error), color: "error" });
          return;
        }
        // 読み直して一覧から消えるまで、削除中として扱う
        await reload();
      }
      // 猫のページ・タイムラインなど、サーバーで作る画面に古い内容を残さない
      router.refresh();
    },
    [mutate, reload, router],
  );
}

/**
 * 編集画面の `DeleteRecordButton` から、編集しているものを GraphQL で削除する関数を返す。削除したら `redirectTo` へ移る。
 * 失敗したらトーストで知らせ、画面に残る。ほかの人がすでに削除していたときは、削除できたのと同じに扱う
 */
export function useGraphqlDeleteAndLeave<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
  redirectTo: string,
): (variables: Variables) => Promise<SubmitRedirect> {
  const mutate = useGraphqlMutation(document);
  return useCallback(
    async (variables) => {
      try {
        await mutate(variables);
      } catch (error) {
        if (!(error instanceof GraphqlRequestError)) {
          throw error;
        }
        if (error.code !== "NOT_FOUND") {
          addToast({ title: toToastMessage(error), color: "error" });
          return {};
        }
      }
      return { redirectTo };
    },
    [mutate, redirectTo],
  );
}
