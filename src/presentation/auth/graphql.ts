import { formatDeviceName } from "@/domain/auth/deviceName";
import {
  deleteUserSession,
  deleteUserSessions,
  listUserSessions,
} from "@/infrastructure/auth/sessions";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/presentation/graphql/builder";
import type {
  GraphqlContext,
  GraphqlSession,
} from "@/presentation/graphql/context";
import { notFoundError } from "@/presentation/graphql/errors";
import { viewerRef } from "@/presentation/users/graphql";
import { logoutDestination } from "./logoutRedirect";

type LoginSession = Awaited<ReturnType<typeof listUserSessions>>[number];

/** ログイン中のユーザーのセッション（端末） */
const loginSessionRef = graphqlObjectRef<LoginSession>("LoginSession");

/** ログアウトの結果。この端末をログアウトしていなければ `redirectTo` は null */
type LogoutResult = { redirectTo: string | null };

const logoutPayloadRef = graphqlObjectRef<LogoutResult>("LogoutPayload");

/** この端末のセッションを削除した後に呼ぶ。応答で Cookie も消させる */
export function endCurrentSession(ctx: GraphqlContext): {
  redirectTo: string;
} {
  requireLoginSession(ctx).end();
  return { redirectTo: logoutDestination(ctx.env, ctx.origin) };
}

/** 端末のログイン。外部接続の API には、端末を扱う項目を公開していないため、ないときは不具合 */
function requireLoginSession({ session }: GraphqlContext): GraphqlSession {
  if (!session) {
    throw new Error("端末のログインがないリクエストです");
  }
  return session;
}

export function defineAuthGraphql(builder: GraphqlBuilder) {
  builder.objectType(loginSessionRef(builder), {
    description: "ログインしている端末",
    fields: (t) => ({
      id: t.exposeID("id"),
      deviceName: t.string({
        description:
          "端末の名前（「iPhone・Safari」など）。わからなければ「不明な端末」",
        resolve: ({ userAgent }) => formatDeviceName(userAgent),
      }),
      isCurrent: t.exposeBoolean("isCurrent", {
        description: "このリクエストを送った端末か",
      }),
      loggedInAt: t.expose("createdAt", { type: "DateTime" }),
      lastAccessedAt: t.expose("refreshedAt", {
        type: "DateTime",
        description:
          "最後に使った日。1 日に 1 回だけ記録するため、実際に最後に使った日時は、これより 1 日ほど後のことがある",
      }),
    }),
  });

  builder.objectField(viewerRef(builder), "loginSessions", (t) =>
    t.field({
      type: [loginSessionRef(builder)],
      description:
        "ログインしている端末。このリクエストを送った端末が先頭で、ほかは最後に使った日の新しい順",
      resolve: ({ id }, _args, ctx) =>
        listUserSessions(id, requireLoginSession(ctx).id, ctx.env.DB),
    }),
  );

  builder.objectType(logoutPayloadRef(builder), {
    fields: (t) => ({
      isCurrent: t.boolean({
        description:
          "このリクエストを送った端末をログアウトしたか。true なら、この後のリクエストは UNAUTHENTICATED になる",
        resolve: ({ redirectTo }) => redirectTo !== null,
      }),
      redirectTo: t.exposeString("redirectTo", {
        nullable: true,
        description:
          "このリクエストを送った端末をログアウトしたとき、Web の画面が続けて移る URL かパス。ログインに使ったサービス（Auth0）からもログアウトして、ログイン画面に戻る。ほかの端末だけをログアウトしたときは null",
      }),
    }),
  });

  builder.mutationField("logout", (t) =>
    t.field({
      type: logoutPayloadRef(builder),
      description: "このリクエストを送った端末をログアウトする",
      resolve: async (_root, _args, ctx) => {
        await deleteUserSession(
          ctx.user.id,
          requireLoginSession(ctx).id,
          ctx.env.DB,
        );
        return endCurrentSession(ctx);
      },
    }),
  );

  builder.mutationField("logoutAllDevices", (t) =>
    t.field({
      type: logoutPayloadRef(builder),
      description:
        "このリクエストを送った端末を含めて、すべての端末をログアウトする",
      resolve: async (_root, _args, ctx) => {
        await deleteUserSessions(ctx.user.id, ctx.env.DB);
        return endCurrentSession(ctx);
      },
    }),
  );

  builder.mutationField("logoutSession", (t) =>
    t.field({
      type: logoutPayloadRef(builder),
      description: "端末を選んでログアウトする",
      args: {
        id: t.arg.id({
          required: true,
          description: "Viewer.loginSessions の ID",
        }),
      },
      resolve: async (_root, { id }, ctx) => {
        if (!(await deleteUserSession(ctx.user.id, id, ctx.env.DB))) {
          throw notFoundError("ログインしている端末");
        }
        return id === requireLoginSession(ctx).id
          ? endCurrentSession(ctx)
          : { redirectTo: null };
      },
    }),
  );
}
