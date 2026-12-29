import {
  type DeleteAccountResult,
  deleteAccount,
} from "@/application/account-deletion/deleteAccount";
import type { User } from "@/db/schema";
import {
  ACCOUNT_DELETION_ACTIONS,
  type AccountDeletionHousehold,
  type AccountDeletionPlan,
} from "@/domain/account-deletion/accountDeletion";
import { canDeleteAccount } from "@/domain/account-deletion/availability";
import { endCurrentSession } from "@/features/auth/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import { AppGraphqlError } from "@/features/graphql/presentation/errors";
import {
  householdMemberRef,
  householdRef,
  loadHousehold,
} from "@/features/households/presentation/graphql";
import { viewerRef } from "@/features/users/presentation/graphql";
import { getAccountDeletionPlan } from "@/infrastructure/account-deletion/queries";

const planRef = graphqlObjectRef<AccountDeletionPlan>("AccountDeletionPlan");

const householdPlanRef = graphqlObjectRef<AccountDeletionHousehold>(
  "AccountDeletionHousehold",
);

const deleteAccountPayloadRef = graphqlObjectRef<{ redirectTo: string }>(
  "DeleteAccountPayload",
);

function toGraphqlError(
  reason: Extract<DeleteAccountResult, { ok: false }>["reason"],
): AppGraphqlError {
  switch (reason) {
    case "changed":
      return new AppGraphqlError(
        "CONFLICT",
        "家やねこの情報が変わりました。内容をもう一度確かめてください",
      );
    case "successors": {
      const message = "次のオーナーを選んでください";
      return new AppGraphqlError("BAD_USER_INPUT", message, {
        fieldErrors: { successors: [message] },
      });
    }
    case "unavailable":
      return new AppGraphqlError(
        "INTERNAL_SERVER_ERROR",
        "アカウントを削除できませんでした。時間をおいて、もう一度お試しください",
      );
  }
}

/**
 * アカウントの削除をまだ使えないユーザーには、ないものとして返す（Web の画面は 404 のページになる）。
 * 公開するときに外す（#1053）
 */
function requireAvailable(user: User) {
  if (!canDeleteAccount(user)) {
    throw new AppGraphqlError(
      "NOT_FOUND",
      "アカウントの削除は、まだ使えません",
    );
  }
}

/** アカウントの削除（#941・#968）。Web の画面もスマホアプリも、同じ確認を経て削除する */
export function defineAccountDeletionGraphql(builder: GraphqlBuilder) {
  const ActionEnum = builder.enumType("AccountDeletionAction", {
    description:
      "アカウントを削除したときの家の扱い。DELETE はほかに誰もいない家で、ねこ・記録ごと削除する。TRANSFER は自分がオーナーで、ほかのメンバーがいる家で、選んだ人がオーナーを引き継ぐ。LEAVE はほかの人がオーナーの家で、メンバーから外れるだけ",
    values: graphqlEnumValues(ACCOUNT_DELETION_ACTIONS),
  });

  builder.objectType(householdPlanRef(builder), {
    description: "アカウントを削除したときに、家がどうなるか",
    fields: (t) => ({
      household: t.field({
        type: householdRef(builder),
        description: "DELETE のときは、この家のねこ（cats）も削除される",
        resolve: ({ id }, _args, ctx) => loadHousehold(ctx, id),
      }),
      action: t.expose("action", { type: ActionEnum }),
      successorCandidates: t.expose("successorCandidates", {
        type: [householdMemberRef(builder)],
        description:
          "次のオーナーに選べる人。家に参加した順。TRANSFER のときだけ入る",
      }),
    }),
  });

  builder.objectType(planRef(builder), {
    description:
      "アカウントを削除すると何が起きるか。削除する前に見せて、確かめてもらう",
    fields: (t) => ({
      version: t.exposeString("version", {
        description:
          "確かめた内容を表す値。deleteAccount に渡す。家・メンバー・ねこが変わると変わる",
      }),
      households: t.expose("households", {
        type: [householdPlanRef(builder)],
        description: "入っている家。DELETE・TRANSFER・LEAVE の順",
      }),
    }),
  });

  builder.objectField(viewerRef(builder), "accountDeletion", (t) =>
    t.field({
      type: planRef(builder),
      description: "アカウントを削除すると何が起きるか",
      resolve: (viewer, _args, { env }) => {
        requireAvailable(viewer);
        return getAccountDeletionPlan(viewer.id, env.DB);
      },
    }),
  );

  const SuccessorInput = builder.inputType("HouseholdSuccessorInput", {
    description: "家を引き継ぐ人",
    fields: (t) => ({
      householdId: t.id({ required: true }),
      userId: t.id({
        required: true,
        description: "successorCandidates の userId",
      }),
    }),
  });
  const DeleteAccountInput = builder.inputType("DeleteAccountInput", {
    fields: (t) => ({
      version: t.string({
        required: true,
        description: "確かめてもらった AccountDeletionPlan.version",
      }),
      successors: t.field({
        type: [SuccessorInput],
        required: true,
        description: "TRANSFER の家ごとに 1 人。なければ空にする",
      }),
    }),
  });

  builder.objectType(deleteAccountPayloadRef(builder), {
    fields: (t) => ({
      redirectTo: t.exposeString("redirectTo", {
        description:
          "Web の画面が続けて移る URL かパス。ログインに使ったサービス（Auth0）からもログアウトして、ログイン画面に戻る。スマホアプリでは使わない",
      }),
    }),
  });

  builder.mutationField("deleteAccount", (t) =>
    t.field({
      type: deleteAccountPayloadRef(builder),
      description:
        "ログイン中のユーザーのアカウントを削除する。元に戻せない。すべての端末・AI との接続・API トークンが使えなくなり、この後のリクエストは UNAUTHENTICATED になる。確かめた後に家・メンバー・ねこが変わっていたら、何も削除せずに CONFLICT を返すため、accountDeletion を読み直して、もう一度確かめてもらう",
      args: { input: t.arg({ type: DeleteAccountInput, required: true }) },
      resolve: async (_root, { input }, ctx) => {
        requireAvailable(ctx.user);
        const result = await deleteAccount(ctx.user, input, ctx.env);
        if (!result.ok) {
          throw toGraphqlError(result.reason);
        }
        return endCurrentSession(ctx);
      },
    }),
  );
}
