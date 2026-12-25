import {
  type AccessPermissions,
  DEFAULT_PERMISSIONS,
} from "@/features/external-access/domain/permissionRules";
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
import { notFoundError } from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { recordContributorAppEnum } from "@/features/record-contributors/presentation/graphql";
import { viewerRef } from "@/features/users/presentation/graphql";
import { detectMcpClientApp } from "../domain/clientApp";
import {
  getUserMcpConnection,
  listUserMcpConnections,
  type McpConnection,
  revokeUserMcpConnection,
} from "../infrastructure/connections";
import {
  listMcpPermissions,
  saveMcpPermissions,
} from "../infrastructure/permissions";
import { formatRedirectUri } from "./consent";

/** ログイン中のユーザーが許可した AI のアプリとの接続。OAuth のクライアントの ID は、応答に出さない */
const aiConnectionRef = graphqlObjectRef<McpConnection>("AiConnection");

/** クライアントの ID → 許可した範囲。保存していない接続は含まない */
const permissionsLoader = graphqlLoader<AccessPermissions>(
  (_clientIds, _args, { user, env }) => listMcpPermissions(user.id, env.DB),
);

async function requireAiConnection(
  { user, env }: GraphqlContext,
  id: string,
): Promise<McpConnection> {
  const connection = await getUserMcpConnection(user.id, id, env.DB);
  if (!connection) {
    throw notFoundError("接続");
  }
  return connection;
}

export function defineAiConnectionGraphql(builder: GraphqlBuilder) {
  builder.objectType(aiConnectionRef(builder), {
    description: "ChatGPT などの AI のアプリに、同意画面で許可した接続",
    fields: (t) => ({
      id: t.exposeID("id"),
      clientName: t.exposeString("clientName", {
        nullable: true,
        description:
          "アプリが名乗った名前。自己申告のため、どのアプリかは destination で確かめてもらう",
      }),
      app: t.field({
        type: recordContributorAppEnum(builder),
        nullable: true,
        description: "接続先からわかるアプリ。わからなければ null",
        resolve: ({ redirectUri }) => detectMcpClientApp(redirectUri),
      }),
      destination: t.string({
        nullable: true,
        description:
          "接続先。Web のアプリはホスト名、それ以外はアプリの URI。わからなければ null",
        resolve: ({ redirectUri }) =>
          redirectUri && formatRedirectUri(redirectUri),
      }),
      permissions: t.field({
        type: accessPermissionsRef(builder),
        resolve: async ({ clientId }, _args, ctx) =>
          (await permissionsLoader(ctx, null).load(clientId)) ??
          DEFAULT_PERMISSIONS,
      }),
      connectedAt: t.expose("createdAt", { type: "DateTime" }),
      lastUsedAt: t.expose("lastUsedAt", {
        type: "DateTime",
        nullable: true,
        description:
          "アプリが最後に使った日時。記録がなければ null。1 分より短い間の利用は反映されない",
      }),
    }),
  });

  builder.objectField(viewerRef(builder), "aiConnections", (t) =>
    t.field({
      type: [aiConnectionRef(builder)],
      description: "AI のアプリとの接続。新しく接続した順",
      resolve: ({ id }, _args, { env }) => listUserMcpConnections(id, env.DB),
    }),
  );
  builder.queryField("aiConnection", (t) =>
    t.field({
      type: aiConnectionRef(builder),
      description: "ログイン中のユーザーの、AI のアプリとの接続",
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, { id }, ctx) => requireAiConnection(ctx, id),
    }),
  );

  builder.mutationField("updateAiConnectionPermissions", (t) =>
    t.field({
      type: defineSavePayload(
        builder,
        "AiConnection",
        aiConnectionRef(builder),
        { field: "aiConnection" },
      ),
      description:
        "AI のアプリに許可する範囲を変える。接続済みのアプリにもすぐに反映される",
      args: {
        id: t.arg.id({ required: true }),
        permissions: t.arg({
          type: accessPermissionsInput(builder),
          required: true,
        }),
      },
      resolve: async (_root, { id, permissions }, ctx) => {
        const connection = await requireAiConnection(ctx, id);
        await saveMcpPermissions(
          ctx.user.id,
          connection.clientId,
          await parsePermissionsArg(ctx, permissions),
          ctx.env.DB,
        );
        return { item: connection };
      },
    }),
  );

  builder.mutationField("revokeAiConnection", (t) =>
    t.id({
      description:
        "AI のアプリとの接続を解除し、その ID を返す。アプリは次のリクエストから使えなくなる",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, { user, env }) => {
        if (!(await revokeUserMcpConnection(user.id, id, env.DB))) {
          throw notFoundError("接続");
        }
        return id;
      },
    }),
  );
}
