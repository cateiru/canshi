import type { User } from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import type { GraphqlEnv } from "@/features/graphql/presentation/context";
import { createGraphqlSchema } from "@/features/graphql/presentation/schema";
import {
  executeGraphql,
  type GraphqlResult,
} from "@/features/graphql/testing/executeGraphql";
import {
  type AccessPermissions,
  DEFAULT_PERMISSIONS,
} from "../domain/permissionRules";
import { loadExternalGraphqlAccess } from "../presentation/graphql/access";
import { EXTERNAL_RESTRICTION } from "../presentation/graphql/restriction";

export const externalSchema = createGraphqlSchema(EXTERNAL_RESTRICTION);

/** 記録を操作した人として残す、テスト用のトークンの ID */
export const TEST_API_TOKEN_ID = "token-1";

/**
 * テスト用に、許可した範囲を決めて、外部接続の API の GraphQL を実行する。トークンの確認・レート制限は通さない
 * （`src/features/api/presentation/graphqlHandler.test.ts` で確かめる）
 */
export async function executeExternalGraphql(
  user: User,
  permissions: Partial<AccessPermissions>,
  query: string,
  variables?: Record<string, unknown>,
  env?: Partial<GraphqlEnv>,
): Promise<GraphqlResult> {
  return executeGraphql(user, query, variables, {
    schema: externalSchema,
    env,
    access: await loadExternalGraphqlAccess(
      user,
      { ...DEFAULT_PERMISSIONS, ...permissions },
      {
        name: "このトークン",
        settings: "設定",
        howToAllow: "許可してください",
      },
      TEST_D1,
    ),
    actor: {
      userId: user.id,
      mcpClientId: null,
      apiTokenId: TEST_API_TOKEN_ID,
    },
  });
}
