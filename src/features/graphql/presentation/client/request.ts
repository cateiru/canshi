import type { DocumentTypeDecoration } from "@graphql-typed-document-node/core";
/** `pnpm graphql:codegen` で作ったクエリ（`XxxDocument`）。実体は文字列で、結果と変数の型を持つ */
export type GraphqlDocument<Data, Variables> = DocumentTypeDecoration<
  Data,
  Variables
>;

/** GraphQL のパス。サーバー側（`../server.ts`）の定義は、サーバーのライブラリごと読み込むため使わない */
const GRAPHQL_PATH = "/api/app/graphql";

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

type GraphqlResponse<Data> = {
  data?: Data | null;
  errors?: {
    message: string;
    extensions?: { code?: string; fieldErrors?: GraphqlFieldErrors };
  }[];
};

/**
 * GraphQL を実行する。応答にエラーがあれば、一部の項目だけのエラーでも `GraphqlRequestError` を投げる。
 * 画面からは直接呼ばず、`useGraphqlQuery`・`useGraphqlMutation` を使う
 */
export async function requestGraphql<Data, Variables>(
  document: GraphqlDocument<Data, Variables>,
  variables: Variables,
  signal?: AbortSignal,
): Promise<Data> {
  let body: GraphqlResponse<Data>;
  try {
    const response = await fetch(GRAPHQL_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: document.toString(), variables }),
      signal,
    });
    body = await response.json();
  } catch (error) {
    // 画面を離れたときなど、呼び出し側が止めたもの
    if (signal?.aborted) {
      throw error;
    }
    throw new GraphqlRequestError(
      "通信できませんでした。電波の状態を確かめて、もう一度お試しください",
      "NETWORK_ERROR",
    );
  }

  const error = body.errors?.[0];
  if (error || !body.data) {
    throw new GraphqlRequestError(
      error?.message ??
        "サーバーでエラーが発生しました。時間をおいて、もう一度お試しください",
      error?.extensions?.code ?? "INTERNAL_SERVER_ERROR",
      error?.extensions?.fieldErrors,
    );
  }
  return body.data;
}
