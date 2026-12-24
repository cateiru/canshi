import type { User } from "@/db/schema";
import type { GraphqlEnv } from "../presentation/context";
import { createGraphqlSchema } from "../presentation/schema";
import { createGraphqlServer, GRAPHQL_PATH } from "../presentation/server";

const server = createGraphqlServer(createGraphqlSchema());

// biome-ignore lint/suspicious/noExplicitAny: 応答の形はクエリごとに違い、テストの中だけで読む
type GraphqlData = any;

export type GraphqlResult = {
  data?: GraphqlData;
  errors?: {
    message: string;
    extensions: { code: string; fieldErrors?: Record<string, string[]> };
  }[];
};

/**
 * テスト用に、ログイン中のユーザーを決めて GraphQL を実行する。上限・エラーの変換は本番と同じものを通す。
 * ログインの確認・レート制限・送り方の確認は通さない（`handler.test.ts` で確かめる）
 */
export async function executeGraphql(
  user: User,
  query: string,
  variables?: Record<string, unknown>,
): Promise<GraphqlResult> {
  const response = await server.fetch(
    new Request(`https://canshi.test${GRAPHQL_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
    }),
    { user, env: { DB: {} } as GraphqlEnv },
  );
  return (await response.json()) as GraphqlResult;
}
