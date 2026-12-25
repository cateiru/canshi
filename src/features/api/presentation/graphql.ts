import {
  accessPermissionsInput,
  accessPermissionsRef,
  parsePermissionsArg,
} from "@/features/external-access/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import {
  notFoundError,
  parseGraphqlInput,
  rateLimitedError,
} from "@/features/graphql/presentation/errors";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { viewerRef } from "@/features/users/presentation/graphql";
import {
  createApiToken,
  deleteApiToken,
  updateApiTokenPermissions,
} from "../application/mutations";
import { type ApiTokenExpiration, isApiTokenExpired } from "../domain/apiToken";
import {
  API_TOKEN_NAME_MAX_LENGTH,
  apiTokenFormSchema,
} from "../domain/schema";
import {
  type ApiTokenSummary,
  getApiTokenForUser,
  listApiTokensForUser,
} from "../infrastructure/queries";

/** ログイン中のユーザーが発行した API トークン。トークンそのものは保存していないため、項目に持たない */
const apiTokenRef = graphqlObjectRef<ApiTokenSummary>("ApiToken");

const createPayloadRef = graphqlObjectRef<{
  apiToken: ApiTokenSummary;
  token: string;
}>("CreateApiTokenPayload");

/** GraphQL の enum の名前は数字から始められないため、名前を付ける */
const EXPIRATION_VALUES = {
  ONE_DAY: { value: "1d" },
  SEVEN_DAYS: { value: "7d" },
  THIRTY_DAYS: { value: "30d" },
  NINETY_DAYS: { value: "90d" },
  NEVER: { value: "none", description: "期限なし" },
} as const satisfies Record<
  string,
  { value: ApiTokenExpiration; description?: string }
>;

async function requireApiToken(
  { user, env }: GraphqlContext,
  id: string,
): Promise<ApiTokenSummary> {
  const token = await getApiTokenForUser(user.id, id, env.DB);
  if (!token) {
    throw notFoundError("トークン");
  }
  return token;
}

export function defineApiTokenGraphql(builder: GraphqlBuilder) {
  const ApiTokenExpirationEnum = builder.enumType("ApiTokenExpiration", {
    description: "API トークンを発行してから、使えなくなるまでの期間",
    values: EXPIRATION_VALUES,
  });

  builder.objectType(apiTokenRef(builder), {
    description: "API（/api/v1）を使うためのトークン",
    fields: (t) => ({
      id: t.exposeID("id"),
      name: t.exposeString("name"),
      expiresAt: t.expose("expiresAt", {
        type: "DateTime",
        nullable: true,
        description: "使えなくなる日時。期限なしなら null",
      }),
      isExpired: t.boolean({
        description: "期限が切れているか",
        resolve: (token) => isApiTokenExpired(token, new Date()),
      }),
      lastUsedAt: t.expose("lastUsedAt", {
        type: "DateTime",
        nullable: true,
        description: "最後に使った日時。まだ使っていなければ null",
      }),
      permissions: t.expose("permissions", {
        type: accessPermissionsRef(builder),
      }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
    }),
  });

  builder.objectField(viewerRef(builder), "apiTokens", (t) =>
    t.field({
      type: [apiTokenRef(builder)],
      description:
        "発行した API トークン。期限が切れたものを含む。新しく発行した順",
      resolve: ({ id }, _args, { env }) => listApiTokensForUser(id, env.DB),
    }),
  );
  builder.queryField("apiToken", (t) =>
    t.field({
      type: apiTokenRef(builder),
      description: "ログイン中のユーザーが発行した API トークン",
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, { id }, ctx) => requireApiToken(ctx, id),
    }),
  );

  builder.objectType(createPayloadRef(builder), {
    fields: (t) => ({
      apiToken: t.expose("apiToken", { type: apiTokenRef(builder) }),
      token: t.exposeString("token", {
        description:
          "発行したトークン。返すのはこのときだけで、後から読むことはできない",
      }),
    }),
  });
  const CreateApiTokenInput = builder.inputType("CreateApiTokenInput", {
    fields: (t) => ({
      name: t.string({
        required: true,
        description: `${API_TOKEN_NAME_MAX_LENGTH} 文字以内`,
      }),
      expiration: t.field({ type: ApiTokenExpirationEnum, required: true }),
      permissions: t.field({
        type: accessPermissionsInput(builder),
        required: true,
      }),
    }),
  });
  builder.mutationField("createApiToken", (t) =>
    t.field({
      type: createPayloadRef(builder),
      description: "API トークンを発行する",
      args: { input: t.arg({ type: CreateApiTokenInput, required: true }) },
      resolve: async (_root, { input }, ctx) => {
        const { user, env } = ctx;
        const { permissions: permissionsInput, ...values } = input;
        const parsed = parseGraphqlInput(apiTokenFormSchema, values);
        const permissions = await parsePermissionsArg(ctx, permissionsInput);
        // 短い時間に大量に発行されないよう、画面と合わせてユーザーごとに数える
        if (
          await isRateLimited("api-token-issue", { userId: user.id }, { env })
        ) {
          throw rateLimitedError();
        }
        const { id, token } = await createApiToken(
          user.id,
          parsed,
          permissions,
          env.DB,
        );
        return { apiToken: await requireApiToken(ctx, id), token };
      },
    }),
  );

  builder.mutationField("updateApiTokenPermissions", (t) =>
    t.field({
      type: defineSavePayload(builder, "ApiToken", apiTokenRef(builder), {
        field: "apiToken",
      }),
      description:
        "API トークンに許可する範囲を変える。次のリクエストから反映される",
      args: {
        id: t.arg.id({ required: true }),
        permissions: t.arg({
          type: accessPermissionsInput(builder),
          required: true,
        }),
      },
      resolve: async (_root, args, ctx) => {
        const { id } = await requireApiToken(ctx, args.id);
        await updateApiTokenPermissions(
          ctx.user.id,
          id,
          await parsePermissionsArg(ctx, args.permissions),
          ctx.env.DB,
        );
        return { item: await requireApiToken(ctx, id) };
      },
    }),
  );

  builder.mutationField("deleteApiToken", (t) =>
    t.id({
      description:
        "API トークンを、アクセスの履歴とあわせて削除し、その ID を返す。次のリクエストから使えなくなる",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, { user, env }) => {
        if (!(await deleteApiToken(user.id, id, env.DB))) {
          throw notFoundError("トークン");
        }
        return id;
      },
    }),
  );
}
