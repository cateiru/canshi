"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import type { SubmitRedirect } from "@/features/navigation/types";
import { goToLogin, isUnauthenticated } from "./login";
import {
  type GraphqlDocument,
  type GraphqlFieldErrors,
  GraphqlRequestError,
  requestGraphql,
} from "./request";

/**
 * GraphQL で書き込む関数を返す。成功したら、ほかの画面で読んであるデータを捨て、次に開いたときに読み直させる。
 * 表示中のものは読み直さない（フォームでは、すぐに別の画面へ移るため）。表示中の一覧から
 * 削除するときは `useGraphqlDelete` を使う
 */
export function useGraphqlMutation<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
): (variables: Variables) => Promise<Data> {
  const queryClient = useQueryClient();
  return useCallback(
    async (variables) => {
      let data: Data;
      try {
        data = await requestGraphql(document, variables);
      } catch (error) {
        if (isUnauthenticated(error)) {
          goToLogin();
        }
        throw error;
      }
      queryClient.removeQueries({ type: "inactive" });
      await queryClient.invalidateQueries({ refetchType: "none" });
      return data;
    },
    [document, queryClient],
  );
}

/** GraphQL で保存するフォームの状態。`useSubmitActionState` に渡す */
export type GraphqlFormState<FieldErrors = GraphqlFieldErrors> =
  SubmitRedirect & {
    fieldErrors?: FieldErrors;
    formError?: string;
  };

/**
 * フォームの保存を実行し、結果をフォームの状態にする。成功したら `redirectTo` へ移り、
 * サーバーが断ったときは、項目ごとのエラーかフォーム全体のエラーを表示する
 */
export async function submitGraphqlForm(
  save: () => Promise<unknown>,
  redirectTo: string,
): Promise<GraphqlFormState> {
  try {
    await save();
    return { redirectTo };
  } catch (error) {
    if (!(error instanceof GraphqlRequestError)) {
      throw error;
    }
    return error.fieldErrors && Object.keys(error.fieldErrors).length > 0
      ? { fieldErrors: error.fieldErrors }
      : { formError: error.message };
  }
}
