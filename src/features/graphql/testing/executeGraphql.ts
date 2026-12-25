import type { GraphQLSchema } from "graphql";
import type { User } from "@/db/schema";
import { requireD1Argument } from "@/db/testing/testDb";
import type { GraphqlEnv, GraphqlSession } from "../presentation/context";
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

type ExecuteOptions = {
  /** 差し替えるバインディング（R2 など） */
  env?: Partial<GraphqlEnv>;
  /** 端末のログイン。ログイン・ログアウトを確かめるテストだけで指定する */
  session?: GraphqlSession;
  /** まだ画面に出していない共通の部品を確かめるときの、テスト用のスキーマ */
  schema?: GraphQLSchema;
};

/**
 * テスト用に、ログイン中のユーザーを決めて GraphQL を実行する。上限・エラーの変換は本番と同じものを通す。
 * ログインの確認・レート制限・送り方の確認は通さない（`handler.test.ts` で確かめる）。
 *
 * `@/db/client` を `@/db/testing/testDb` に差し替えたテストでは、D1 を引数で渡していない読み書きが失敗する
 */
export async function executeGraphql(
  user: User,
  query: string,
  variables?: Record<string, unknown>,
  { env, session, schema }: ExecuteOptions = {},
): Promise<GraphqlResult> {
  const { fetch } = schema ? createGraphqlServer(schema) : server;
  const response = await requireD1Argument(async () =>
    fetch(
      new Request(`https://canshi.test${GRAPHQL_PATH}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, variables }),
      }),
      {
        user,
        session: session ?? { token: "test-session", end: () => {} },
        env: { DB: {}, ...env } as GraphqlEnv,
        origin: "https://canshi.test",
      },
    ),
  );
  return (await response.json()) as GraphqlResult;
}

/** 最初のエラーの種類 */
export const errorCodeOf = (result: GraphqlResult) =>
  result.errors?.[0].extensions.code;
