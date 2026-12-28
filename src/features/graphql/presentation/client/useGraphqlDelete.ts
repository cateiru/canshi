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
 * `useGraphqlQuery` が返すものを渡す。一覧を読み直すまでを、削除の途中として扱う。失敗したらトーストで知らせる。
 * ほかの人や別のタブがすでに削除していたときは、削除できたのと同じに扱う。
 * 接続の解除・端末のログアウトのように、一覧から取り除く操作にも使う。取り除けたことを知らせるには、返す関数の 2 つ目の
 * 引数に、一覧を読み直した後に行うことを渡す
 */
export function useGraphqlDelete<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
  reload: () => Promise<void>,
): (variables: Variables, onDeleted?: () => void) => Promise<void> {
  const router = useRouter();
  const mutate = useGraphqlMutation(document);
  return useCallback(
    async (variables, onDeleted) => {
      let isDeleted = true;
      try {
        await mutate(variables);
      } catch (error) {
        if (!(error instanceof GraphqlRequestError)) {
          throw error;
        }
        if (error.code !== "NOT_FOUND") {
          isDeleted = false;
          addToast({ title: toToastMessage(error), color: "error" });
        }
      }
      // 猫の記録は、読み直すのを待たずに一覧から消える（`cache.ts`）。ほかのものは、読み直すと消える。
      // 失敗したときも、使われているため削除できなくなったなど、今の内容を出す
      await reload();
      // 猫のページ・タイムラインなど、サーバーで作る画面に古い内容を残さない
      router.refresh();
      if (isDeleted) {
        onDeleted?.();
      }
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
