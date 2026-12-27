"use client";

import { useCallback } from "react";
import { useClient } from "urql";
import type { SubmitRedirect } from "@/features/navigation/types";
import { goToLogin, isUnauthenticated } from "./login";
import {
  type GraphqlDocument,
  type GraphqlFieldErrors,
  GraphqlRequestError,
  toGraphqlRequestError,
  toUrqlRequest,
} from "./request";

/**
 * GraphQL で書き込む関数を返す。失敗したら `GraphqlRequestError` を投げる。成功したら、読んである一覧を
 * `cache.ts` の `updates` に従って直す。表示中の一覧から削除するときは `useGraphqlDelete` を使う
 */
export function useGraphqlMutation<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
): (variables: Variables) => Promise<Data> {
  const client = useClient();
  return useCallback(
    async (variables) => {
      const { data, error } = await client
        .executeMutation(toUrqlRequest(document, variables))
        .toPromise();
      if (error) {
        const requestError = toGraphqlRequestError(error);
        if (isUnauthenticated(requestError)) {
          goToLogin();
        }
        throw requestError;
      }
      return data as Data;
    },
    [document, client],
  );
}

/** GraphQL で保存するフォームの状態。`useSubmitActionState` に渡す */
export type GraphqlFormState<FieldErrors = GraphqlFieldErrors> =
  SubmitRedirect & {
    fieldErrors?: FieldErrors;
    formError?: string;
  };

type GraphqlFormErrorOptions = {
  /** 入力欄のない項目（記録の掃除対象など）。エラーを、フォーム全体のエラーとして表示する */
  hiddenFields?: readonly string[];
};

/**
 * フォームの保存を実行し、結果をフォームの状態にする。成功したら `redirectTo` へ移り、
 * サーバーが断ったときは、項目ごとのエラーかフォーム全体のエラーを表示する
 */
export async function submitGraphqlForm(
  save: () => Promise<unknown>,
  redirectTo: string,
  options?: GraphqlFormErrorOptions,
): Promise<GraphqlFormState> {
  try {
    await save();
    return { redirectTo };
  } catch (error) {
    return toGraphqlFormErrors(error, options);
  }
}

/** サーバーが断った理由を、項目ごとのエラーかフォーム全体のエラーにする。GraphQL のほかの例外は投げ直す */
export function toGraphqlFormErrors(
  error: unknown,
  { hiddenFields = [] }: GraphqlFormErrorOptions = {},
): Pick<GraphqlFormState, "fieldErrors" | "formError"> {
  if (!(error instanceof GraphqlRequestError)) {
    throw error;
  }
  for (const field of hiddenFields) {
    const formError = error.fieldErrors?.[field]?.[0];
    if (formError) {
      return { formError };
    }
  }
  return error.fieldErrors && Object.keys(error.fieldErrors).length > 0
    ? { fieldErrors: error.fieldErrors }
    : { formError: error.message };
}
