import type { GraphQLSchema } from "graphql";
import type { RecordActor, User } from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import type { ExternalGraphqlAccess } from "@/features/external-access/presentation/graphql/access";
import type { Defer } from "@/features/shared/defer";
import { userActor } from "@/features/shared/recordActor";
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
  /** 外部接続の API で、トークンに許可した範囲と、操作した人として残すもの */
  access?: ExternalGraphqlAccess;
  actor?: RecordActor;
  /** 応答の後の処理の登録。省略すると、すぐに実行する */
  defer?: Defer;
  /** まだ画面に出していない共通の部品を確かめるときの、テスト用のスキーマ */
  schema?: GraphQLSchema;
};

/**
 * テスト用に、ログイン中のユーザーを決めて GraphQL を実行する。上限・エラーの変換は本番と同じものを通す。
 * ログインの確認・レート制限・送り方の確認は通さない（`handler.test.ts` で確かめる）
 */
export async function executeGraphql(
  user: User,
  query: string,
  variables?: Record<string, unknown>,
  { env, session, access, actor, defer, schema }: ExecuteOptions = {},
): Promise<GraphqlResult> {
  const { fetch } = schema ? createGraphqlServer(schema) : server;
  const response = await fetch(
    new Request(`https://canshi.test${GRAPHQL_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
    }),
    {
      user,
      actor: actor ?? userActor(user),
      session: session ?? { token: "test-session", end: () => {} },
      access: access ?? null,
      env: { DB: TEST_D1, ...env } as GraphqlEnv,
      defer: defer ?? ((task) => void task()),
      origin: "https://canshi.test",
    },
  );
  return (await response.json()) as GraphqlResult;
}

/** 最初のエラーの種類 */
export const errorCodeOf = (result: GraphqlResult) =>
  result.errors?.[0].extensions.code;
