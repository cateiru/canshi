import type { DocumentTypeDecoration } from "@graphql-typed-document-node/core";
import { type CombinedError, createRequest, type GraphQLRequest } from "urql";

/** `pnpm graphql:codegen` で作ったクエリ（`XxxDocument`）。実体は文字列で、結果と変数の型を持つ */
export type GraphqlDocument<Data, Variables> = DocumentTypeDecoration<
  Data,
  Variables
>;

/** 項目ごとの入力のエラー。項目の名前はフォームの `name` と同じ */
export type GraphqlFieldErrors = Record<string, string[] | undefined>;

/** GraphQL のリクエストの失敗。`message` は画面にそのまま出せる */
export class GraphqlRequestError extends Error {
  constructor(
    message: string,
    /**
     * サーバーが返したエラーの種類（`../errors.ts` の `GraphqlErrorCode`）。
     * サーバーから GraphQL の応答を受け取れなかったときは `NETWORK_ERROR`
     */
    readonly code: string,
    readonly fieldErrors?: GraphqlFieldErrors,
  ) {
    super(message);
    this.name = "GraphqlRequestError";
  }
}

/** 入力欄のない操作のエラーをトーストで出すときの文言。どの項目が正しくないかがあれば、それを出す */
export function toToastMessage(error: GraphqlRequestError): string {
  const [fieldError] = Object.values(error.fieldErrors ?? {}).flat();
  return fieldError ?? error.message;
}

/** urql のリクエストを作る。同じクエリと変数なら `key` も同じになる */
export function toUrqlRequest<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
  variables: Variables,
): GraphQLRequest<Data, Variables & object> {
  return createRequest<Data, Variables & object>(
    document.toString(),
    variables as Variables & object,
  );
}

/** urql のエラーを、画面で扱う形にする。一部の項目だけのエラーでも、全体の失敗として扱う */
export function toGraphqlRequestError(
  error: CombinedError,
): GraphqlRequestError {
  const [graphqlError] = error.graphQLErrors;
  if (!graphqlError) {
    return new GraphqlRequestError(
      "通信できませんでした。電波の状態を確かめて、もう一度お試しください",
      "NETWORK_ERROR",
    );
  }
  const { code, fieldErrors } = graphqlError.extensions as {
    code?: string;
    fieldErrors?: GraphqlFieldErrors;
  };
  return new GraphqlRequestError(
    graphqlError.message,
    code ?? "INTERNAL_SERVER_ERROR",
    fieldErrors,
  );
}
