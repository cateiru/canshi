import { GraphQLError } from "graphql";
import { createYoga, maskError } from "graphql-yoga";
import { getSessionUser } from "@/features/auth/infrastructure/sessions";
import { logError } from "@/features/shared/logError";
import type { GraphqlContext, GraphqlEnv } from "./context";
import { createGraphqlSchema } from "./schema";
import { readSessionToken } from "./sessionToken";

/** GraphQL のパス。`/api/v1` は公開 API、`/api/v2` は公開 API の次の版のために空けてある */
export const GRAPHQL_PATH = "/api/app/graphql";

/** 開発用の画面（GraphiQL）を出すか。`next dev` だけで出す */
const isGraphiqlEnabled = process.env.NODE_ENV === "development";

const yoga = createYoga<GraphqlContext>({
  schema: createGraphqlSchema(),
  graphqlEndpoint: GRAPHQL_PATH,
  // 既定では、どの Origin にも Cookie 付きの読み取りを許可する応答を返す。別のサイトからは使わせない
  cors: false,
  graphiql: isGraphiqlEnabled,
  landingPage: false,
  // ファイルは GraphQL で送らない（`/api/media/uploads` を使う）
  multipart: false,
  // Yoga は環境によって独自の Response を作るため、Next.js がそのまま返せる標準のものを使わせる
  fetchAPI: { Response },
  // Yoga のログは利用者の入力を含みうるうえ、共通のログの形にもならないため止め、`maskAndLogError` で残す
  logging: false,
  maskedErrors: { maskError: maskAndLogError },
});

/**
 * GraphQL（`/api/app/graphql`）のリクエストを処理する。Web の画面とスマホアプリの両方から使う。
 *
 * ログインの確認は、クエリの構文解析より前に行う。middleware では確認しない
 * （`src/features/auth/domain/publicPaths.ts`）ため、ここを通さずに実行してはいけない
 */
export async function handleGraphqlRequest(
  request: Request,
  env: GraphqlEnv,
): Promise<Response> {
  // クエリは POST だけで受け付ける。GET を通すのは GraphiQL を開くため
  if (
    request.method !== "POST" &&
    !(isGraphiqlEnabled && request.method === "GET")
  ) {
    return errorResponse(
      405,
      "METHOD_NOT_ALLOWED",
      "GraphQL は POST で送ってください",
      { Allow: "POST" },
    );
  }
  const token = readSessionToken(request.headers);
  const user = token ? await getSessionUser(token, env.DB) : null;
  if (!user) {
    return errorResponse(401, "UNAUTHENTICATED", "ログインが必要です", {
      "WWW-Authenticate": "Bearer",
    });
  }
  const response = await yoga.fetch(request, { user, env });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

/** クエリを実行する前に断るときの応答。GraphQL のエラーと同じ形で返す */
function errorResponse(
  status: number,
  code: string,
  message: string,
  headers: Record<string, string>,
): Response {
  return Response.json(
    { errors: [{ message, extensions: { code } }] },
    { status, headers: { ...headers, "Cache-Control": "private, no-store" } },
  );
}

/** 想定外の例外は、中身を隠して共通のログに残す。クエリの書き間違いなど、返してよいエラーはそのまま返す */
function maskAndLogError(
  error: unknown,
  message: string,
  isDev?: boolean,
): Error {
  const masked = maskError(error, message, isDev);
  if (masked !== error) {
    const original =
      error instanceof GraphQLError ? (error.originalError ?? error) : error;
    logError("GraphQL の処理に失敗しました", original);
  }
  return masked;
}
