import {
  acceptHouseholdInvitation,
  createHouseholdInvitation,
  getHouseholdInvitationPreview,
  revokeHouseholdInvitation,
} from "@/application/households/invitations";
import {
  createHousehold,
  deleteHousehold,
  leaveHousehold,
  removeHouseholdMember,
  renameHousehold,
} from "@/application/households/management";
import { transferHouseholdOwnership } from "@/application/households/ownership";
import type { Cat } from "@/db/schema";
import { householdMembers } from "@/db/schema";
import {
  type HouseholdInvitationPreview,
  householdInvitationPath,
  householdInviterIconPath,
} from "@/domain/entity/household";
import { householdNameFormSchema } from "@/domain/households/schema";
import { catRef } from "@/features/cats/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import {
  AppGraphqlError,
  notFoundError,
  parseGraphqlInput,
  rateLimitedError,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import {
  type HouseholdMemberListItem,
  listCatsForUser,
  listHouseholdMembersByHouseholds,
  listHouseholdsForUser,
  listPendingInvitationsByHouseholds,
  type PendingHouseholdInvitation,
} from "@/infrastructure/households/queries";
import { isRateLimited } from "@/infrastructure/rate-limits/rateLimiter";
import { requireHousehold, type ViewerHousehold } from "./graphqlAccess";

/** 家。ログイン中のユーザーが所属することを確かめた家だけを返す */
export const householdRef = graphqlObjectRef<ViewerHousehold>("Household");

export const householdMemberRef =
  graphqlObjectRef<HouseholdMemberListItem>("HouseholdMember");

const householdInvitationRef = graphqlObjectRef<PendingHouseholdInvitation>(
  "HouseholdInvitation",
);

/** 招待した人のアイコンの URL を作るのに使うため、招待のトークンも持つ */
const invitationPreviewRef = graphqlObjectRef<
  HouseholdInvitationPreview & { token: string }
>("HouseholdInvitationPreview");

const createInvitationPayloadRef = graphqlObjectRef<{
  token: string;
  expiresAt: Date;
}>("CreateHouseholdInvitationPayload");

const householdLoader = graphqlLoader<ViewerHousehold>(
  async (_ids, _args, { user, env }) =>
    new Map(
      (await listHouseholdsForUser(user.id, env.DB)).map((household) => [
        household.id,
        household,
      ]),
    ),
);

/**
 * 家に属するもの（ねこ・ごはん商品など）の `household` を読む。ログイン中のユーザーが参照できることを
 * 確かめたものの家だけを渡すこと。読んだ後に家から外されたときは、見つからないことにする
 */
export async function loadHousehold(
  ctx: GraphqlContext,
  householdId: string | null,
): Promise<ViewerHousehold> {
  const household =
    householdId && (await householdLoader(ctx, null).load(householdId));
  if (!household) {
    throw notFoundError("家");
  }
  return household;
}

const catsLoader = graphqlLoader<Cat[]>(
  async (_householdIds, _args, { user, env }) =>
    Map.groupBy(
      await listCatsForUser(user.id, env.DB),
      // 列は null にできるが、所属する家から引いたねこには必ず家がある
      (cat) => cat.householdId as string,
    ),
);

const membersLoader = graphqlLoader<HouseholdMemberListItem[]>(
  (householdIds, _args, { env }) =>
    listHouseholdMembersByHouseholds(householdIds, env.DB),
);

const invitationsLoader = graphqlLoader<PendingHouseholdInvitation[]>(
  (householdIds, _args, { env }) =>
    listPendingInvitationsByHouseholds(householdIds, env.DB),
);

/** 1 つの家のメンバー・招待の数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_MEMBERS = 4;

const SAVED_HOUSEHOLD = { field: "household" };

export function defineHouseholdGraphql(builder: GraphqlBuilder) {
  const HouseholdRoleEnum = builder.enumType("HouseholdRole", {
    description:
      "家での権限。OWNER（家ごとに 1 人）だけが、家の名前・メンバー・招待を変えられる",
    values: graphqlEnumValues(householdMembers.role.enumValues),
  });

  builder.objectType(householdMemberRef(builder), {
    description: "家のメンバー",
    fields: (t) => ({
      userId: t.exposeID("userId", { directives: { internal: {} } }),
      name: t.exposeString("name"),
      iconMediaAssetId: t.exposeID("iconMediaAssetId", {
        nullable: true,
        directives: { internal: {} },
        description: "アイコンの画像",
      }),
      role: t.expose("role", { type: HouseholdRoleEnum }),
      joinedAt: t.expose("joinedAt", { type: "DateTime" }),
    }),
  });

  builder.objectType(householdInvitationRef(builder), {
    description:
      "まだ使われていない、期限内の招待。URL は発行したときにしか読めない",
    fields: (t) => ({
      id: t.exposeID("id"),
      createdByName: t.exposeString("createdByName", {
        description: "発行した人の名前",
      }),
      expiresAt: t.expose("expiresAt", { type: "DateTime" }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
    }),
  });

  builder.objectType(householdRef(builder), {
    description: "家。ねこ・ごはん商品・支出などが属する",
    fields: (t) => ({
      id: t.exposeID("id"),
      name: t.exposeString("name"),
      viewerRole: t.expose("role", {
        type: HouseholdRoleEnum,
        description: "ログイン中のユーザーの権限",
      }),
      cats: t.field({
        type: [catRef(builder)],
        description: "この家のねこ。新しく登録した順",
        resolve: async (household, _args, ctx) =>
          (await catsLoader(ctx, null).load(household.id)) ?? [],
      }),
      members: t.field({
        type: [householdMemberRef(builder)],
        description: "オーナーが先頭。ほかは参加した順",
        complexity: { field: 1, multiplier: TYPICAL_MEMBERS },
        resolve: async (household, _args, ctx) =>
          (await membersLoader(ctx, null).load(household.id)) ?? [],
      }),
      invitations: t.field({
        type: [householdInvitationRef(builder)],
        directives: { internal: {} },
        nullable: true,
        description:
          "まだ使われていない、期限内の招待。新しい順。オーナーだけが読め、ほかのメンバーでは null",
        complexity: { field: 1, multiplier: TYPICAL_MEMBERS },
        resolve: async (household, _args, ctx) =>
          household.role === "owner"
            ? ((await invitationsLoader(ctx, null).load(household.id)) ?? [])
            : null,
      }),
    }),
  });

  builder.objectField(catRef(builder), "household", (t) =>
    t.field({
      type: householdRef(builder),
      description: "ねこを飼っている家",
      resolve: (cat, _args, ctx) => loadHousehold(ctx, cat.householdId),
    }),
  );

  builder.queryField("households", (t) =>
    t.field({
      type: [householdRef(builder)],
      directives: { api: {} },
      description: "ログイン中のユーザーが所属する家。参加した順",
      resolve: (_root, _args, { user, env }) =>
        listHouseholdsForUser(user.id, env.DB),
    }),
  );

  builder.queryField("household", (t) =>
    t.field({
      type: householdRef(builder),
      directives: { api: {} },
      nullable: true,
      description:
        "家 1 つ。存在しない・所属していないときは、どちらも NOT_FOUND",
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, { id }, ctx) => requireHousehold(ctx, id),
    }),
  );

  defineHouseholdMutations(builder);
  defineInvitationGraphql(builder);
}

function defineHouseholdMutations(builder: GraphqlBuilder) {
  const CreateHouseholdInput = builder.inputType("CreateHouseholdInput", {
    fields: (t) => ({
      name: t.string({ required: true, description: "50 文字以内" }),
    }),
  });
  const UpdateHouseholdInput = builder.inputType("UpdateHouseholdInput", {
    description: "省略した項目は変えない",
    fields: (t) => ({ name: t.string({ description: "50 文字以内" }) }),
  });
  const SaveHouseholdPayload = defineSavePayload(
    builder,
    "Household",
    householdRef(builder),
    SAVED_HOUSEHOLD,
  );

  builder.mutationField("createHousehold", (t) =>
    t.field({
      type: SaveHouseholdPayload,
      description: "家を作成する。作成したユーザーがオーナーになる",
      args: { input: t.arg({ type: CreateHouseholdInput, required: true }) },
      resolve: async (_root, { input }, ctx) => {
        const { name } = parseGraphqlInput(householdNameFormSchema, input);
        const { householdId } = await createHousehold(
          ctx.user.id,
          name,
          ctx.env.DB,
        );
        return { item: await requireHousehold(ctx, householdId) };
      },
    }),
  );

  builder.mutationField("updateHousehold", (t) =>
    t.field({
      type: SaveHouseholdPayload,
      directives: { api: {} },
      description: "家の名前を変える。オーナーだけが変えられる",
      args: {
        id: t.arg.id({ required: true }),
        input: t.arg({ type: UpdateHouseholdInput, required: true }),
      },
      resolve: async (_root, { id, input }, ctx) => {
        const household = await requireHousehold(ctx, id);
        const { name } = parseGraphqlInput(householdNameFormSchema, input, {
          name: household.name,
        });
        requireOk(
          household,
          await renameHousehold(household.id, ctx.user.id, name, ctx.env.DB),
        );
        return { item: await requireHousehold(ctx, household.id) };
      },
    }),
  );

  builder.mutationField("deleteHousehold", (t) =>
    t.id({
      description:
        "家を、ごはん商品・支出の記録などごと削除し、その ID を返す。オーナーだけが、ねこのいない家だけを削除できる。元に戻せない",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        const household = await requireHousehold(ctx, id);
        requireOk(
          household,
          await deleteHousehold(household.id, ctx.user.id, ctx.env),
        );
        return household.id;
      },
    }),
  );

  builder.mutationField("removeHouseholdMember", (t) =>
    t.field({
      type: SaveHouseholdPayload,
      description:
        "メンバーを家から外す。オーナーだけが、自分以外を外せる。外した人は、この家のねこを見られなくなる",
      args: {
        householdId: t.arg.id({ required: true }),
        userId: t.arg.id({ required: true }),
      },
      resolve: async (_root, { householdId, userId }, ctx) => {
        const household = await requireHousehold(ctx, householdId);
        requireOk(
          household,
          await removeHouseholdMember(
            household.id,
            ctx.user.id,
            userId,
            ctx.env.DB,
          ),
        );
        return { item: await requireHousehold(ctx, household.id) };
      },
    }),
  );

  builder.mutationField("transferHouseholdOwnership", (t) =>
    t.field({
      type: SaveHouseholdPayload,
      description:
        "オーナーを、同じ家の別のメンバーに譲る。譲った人は一般のメンバーになる",
      args: {
        householdId: t.arg.id({ required: true }),
        userId: t.arg.id({
          required: true,
          description: "新しくオーナーになるメンバー",
        }),
      },
      resolve: async (_root, { householdId, userId }, ctx) => {
        const household = await requireHousehold(ctx, householdId);
        requireOk(
          household,
          await transferHouseholdOwnership(
            household.id,
            ctx.user.id,
            userId,
            ctx.env.DB,
          ),
        );
        return { item: await requireHousehold(ctx, household.id) };
      },
    }),
  );

  builder.mutationField("leaveHousehold", (t) =>
    t.id({
      description:
        "家から抜け、その家の ID を返す。オーナーは、先にほかのメンバーへオーナーを譲る",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        const household = await requireHousehold(ctx, id);
        const result = await leaveHousehold(
          household.id,
          ctx.user.id,
          ctx.env.DB,
        );
        if (!result.ok) {
          throw new AppGraphqlError("CONFLICT", result.error);
        }
        return household.id;
      },
    }),
  );

  builder.mutationField("acceptHouseholdInvitation", (t) =>
    t.field({
      type: SaveHouseholdPayload,
      description:
        "招待の URL から家に参加する。1 つの招待で参加できるのは 1 人だけ。使えない招待では CONFLICT",
      args: { token: t.arg.string({ required: true }) },
      resolve: async (_root, { token }, ctx) => {
        const result = await acceptHouseholdInvitation(
          token,
          ctx.user.id,
          ctx.env.DB,
        );
        if (!result.ok) {
          throw new AppGraphqlError("CONFLICT", result.error);
        }
        return { item: await requireHousehold(ctx, result.householdId) };
      },
    }),
  );
}

function defineInvitationGraphql(builder: GraphqlBuilder) {
  const InvitationStatusEnum = builder.enumType("HouseholdInvitationStatus", {
    description:
      "VALID=参加できる、MEMBER=すでにその家のメンバー、INVALID=使えない（存在しない・期限切れ・使用済み・無効化済みのどれかは区別しない）",
    values: graphqlEnumValues(["valid", "member", "invalid"]),
  });

  builder.objectType(invitationPreviewRef(builder), {
    description: "招待の URL を開いた人に見せる、招待の内容",
    fields: (t) => ({
      status: t.expose("status", { type: InvitationStatusEnum }),
      householdId: t.id({
        nullable: true,
        description: "status が MEMBER のときだけ入る",
        resolve: (preview) =>
          preview.status === "member" ? preview.householdId : null,
      }),
      householdName: t.string({
        nullable: true,
        description: "status が INVALID なら null",
        resolve: (preview) =>
          preview.status === "invalid" ? null : preview.householdName,
      }),
      createdByName: t.string({
        nullable: true,
        description: "招待した人の名前。status が VALID のときだけ入る",
        resolve: (preview) =>
          preview.status === "valid" ? preview.createdByName : null,
      }),
      createdByIconUrl: t.string({
        nullable: true,
        description:
          "招待した人のアイコンのパス（/invitations/…）。status が VALID で、アイコンがあるときだけ入る",
        resolve: (preview) =>
          preview.status === "valid" && preview.createdByIconMediaAssetId
            ? householdInviterIconPath(
                preview.token,
                preview.createdByIconMediaAssetId,
              )
            : null,
      }),
      expiresAt: t.field({
        type: "DateTime",
        nullable: true,
        description: "status が VALID のときだけ入る",
        resolve: (preview) =>
          preview.status === "valid" ? preview.expiresAt : null,
      }),
    }),
  });

  builder.queryField("householdInvitation", (t) =>
    t.field({
      type: invitationPreviewRef(builder),
      description: "招待の URL の内容。読んだだけでは参加しない",
      args: {
        token: t.arg.string({
          required: true,
          description: "招待の URL（/invitations/<トークン>）のトークン",
        }),
      },
      resolve: async (_root, { token }, { user, env }) => ({
        ...(await getHouseholdInvitationPreview(token, user.id, env.DB)),
        token,
      }),
    }),
  );

  builder.objectType(createInvitationPayloadRef(builder), {
    fields: (t) => ({
      path: t.string({
        description:
          "招待の URL のパス（/invitations/<トークン>）。このときにしか読めない",
        resolve: ({ token }) => householdInvitationPath(token),
      }),
      expiresAt: t.expose("expiresAt", { type: "DateTime" }),
    }),
  });

  builder.mutationField("createHouseholdInvitation", (t) =>
    t.field({
      type: createInvitationPayloadRef(builder),
      description:
        "家への招待の URL を発行する。オーナーだけが発行でき、7 日間、1 人だけが使える",
      args: { householdId: t.arg.id({ required: true }) },
      resolve: async (_root, { householdId }, ctx) => {
        const household = await requireHousehold(ctx, householdId);
        // 短い時間に大量に発行されないよう、画面と合わせてユーザーごとに数える
        if (
          await isRateLimited(
            "invitation-issue",
            { userId: ctx.user.id },
            { env: ctx.env },
          )
        ) {
          throw rateLimitedError();
        }
        const result = await createHouseholdInvitation(
          household.id,
          ctx.user.id,
          ctx.env.DB,
        );
        requireOk(household, result);
        return result;
      },
    }),
  );

  builder.mutationField("revokeHouseholdInvitation", (t) =>
    t.id({
      description:
        "まだ使われていない招待を無効にし、その ID を返す。オーナーだけが無効にできる",
      args: {
        householdId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { householdId, id }, ctx) => {
        const household = await requireHousehold(ctx, householdId);
        requireOk(
          household,
          await revokeHouseholdInvitation(
            household.id,
            ctx.user.id,
            id,
            ctx.env.DB,
          ),
        );
        return id;
      },
    }),
  );
}

type OperationResult = { ok: true } | { ok: false; error: string };

/**
 * オーナーだけができる操作の結果を確かめる。できなかったとき、オーナーでなければ FORBIDDEN、
 * オーナーなら、家の状態（ねこがいる・メンバーがもう抜けたなど）と合わないため CONFLICT にする。
 * できるかどうかは、書き込みの文の中で決まっている
 */
function requireOk<Result extends OperationResult>(
  household: ViewerHousehold,
  result: Result,
): asserts result is Extract<Result, { ok: true }> {
  if (!result.ok) {
    throw new AppGraphqlError(
      household.role === "owner" ? "CONFLICT" : "FORBIDDEN",
      result.error,
    );
  }
}
