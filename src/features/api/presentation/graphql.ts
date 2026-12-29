import {
  type ApiTokenExpiration,
  isApiTokenExpired,
} from "@/domain/api/apiToken";
import { LEGACY_API_TOKEN_MESSAGE } from "@/domain/api/labels";
import {
  API_TOKEN_NAME_MAX_LENGTH,
  apiTokenFormSchema,
} from "@/domain/api/schema";
import {
  accessPermissionsInput,
  accessPermissionsRef,
} from "@/features/external-access/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import {
  invalidInputError,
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
  updateApiTokenCanWrite,
} from "../application/mutations";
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

const PERMISSIONS_DEPRECATION =
  "権限は「読む」「書く」の 2 つになった。canWrite を使う";

/**
 * 細かい範囲を選ぶ、前の画面からの保存を断る。範囲を捨てて保存すると、狭い範囲のつもりのトークンが、
 * すべての家・猫を読めるものになってしまうため
 */
const outdatedPermissionsError = () =>
  invalidInputError({
    permissions: [
      "トークンの権限の選び方が変わりました。ページを読み込み直してください",
    ],
  });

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
    description: "外部接続の API（/api/v2）を使うためのトークン",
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
      canWrite: t.exposeBoolean("canWrite", {
        nullable: true,
        description:
          "書き込みを許可しているか。読み取りはいつでもできる。null は、前の版の API（/api/v1）のトークンで、発行し直す必要がある",
      }),
      permissions: t.expose("permissions", {
        type: accessPermissionsRef(builder),
        description: "前の版の API（/api/v1）のトークンに許可した範囲",
        deprecationReason: PERMISSIONS_DEPRECATION,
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
      canWrite: t.boolean({
        description:
          "書き込みを許可するか。省略すると、読み取りだけができるトークンになる",
      }),
      permissions: t.field({
        type: accessPermissionsInput(builder),
        description: "指定すると BAD_USER_INPUT になる",
        deprecationReason: PERMISSIONS_DEPRECATION,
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
        const { permissions, ...values } = input;
        const parsed = parseGraphqlInput(apiTokenFormSchema, values);
        if (permissions) {
          throw outdatedPermissionsError();
        }
        // 短い時間に大量に発行されないよう、画面と合わせてユーザーごとに数える
        if (
          await isRateLimited("api-token-issue", { userId: user.id }, { env })
        ) {
          throw rateLimitedError();
        }
        const { id, token } = await createApiToken(user.id, parsed, env.DB);
        return { apiToken: await requireApiToken(ctx, id), token };
      },
    }),
  );

  const SavePayload = defineSavePayload(
    builder,
    "ApiToken",
    apiTokenRef(builder),
    { field: "apiToken" },
  );
  const UpdateApiTokenInput = builder.inputType("UpdateApiTokenInput", {
    fields: (t) => ({
      canWrite: t.boolean({ description: "書き込みを許可するか" }),
    }),
  });
  builder.mutationField("updateApiToken", (t) =>
    t.field({
      type: SavePayload,
      description:
        "API トークンの権限を変える。次のリクエストから反映される。前の版の API（/api/v1）のトークンは変えられない",
      args: {
        id: t.arg.id({ required: true }),
        input: t.arg({ type: UpdateApiTokenInput, required: true }),
      },
      resolve: async (_root, { id, input: { canWrite } }, ctx) => {
        const token = await requireApiToken(ctx, id);
        if (token.canWrite === null) {
          throw invalidInputError({}, LEGACY_API_TOKEN_MESSAGE);
        }
        if (typeof canWrite === "boolean") {
          await updateApiTokenCanWrite(ctx.user.id, id, canWrite, ctx.env.DB);
        }
        return { item: await requireApiToken(ctx, id) };
      },
    }),
  );
  builder.mutationField("updateApiTokenPermissions", (t) =>
    t.field({
      type: SavePayload,
      description: "使えない。いつも BAD_USER_INPUT になる",
      deprecationReason: `${PERMISSIONS_DEPRECATION}（updateApiToken）`,
      args: {
        id: t.arg.id({ required: true }),
        permissions: t.arg({
          type: accessPermissionsInput(builder),
          required: true,
        }),
      },
      resolve: () => {
        throw outdatedPermissionsError();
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
