"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { addToast } from "@/components/ui";
import { type GraphqlDocument, GraphqlRequestError } from "./request";
import { useGraphqlMutation } from "./useGraphqlMutation";

/**
 * 一覧の `DeleteRecordButton` から、GraphQL で削除する関数を返す。失敗したらトーストで知らせる。
 * ほかの人がすでに削除していたときは、削除できたのと同じに扱う
 */
export function useGraphqlDelete<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
): (variables: Variables) => Promise<void> {
  const router = useRouter();
  const queryClient = useQueryClient();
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
          addToast({ title: error.message, color: "error" });
          return;
        }
      }
      // 一覧から消えるまで、削除中として扱う
      await queryClient.invalidateQueries();
      // 猫のページ・タイムラインなど、サーバーで作る画面に古い内容を残さない
      router.refresh();
    },
    [mutate, queryClient, router],
  );
}
