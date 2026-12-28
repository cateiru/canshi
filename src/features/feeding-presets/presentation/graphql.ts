import type { FeedingPreset } from "@/db/schema";
import {
  BASE_AMOUNT_DESCRIPTION,
  feedingEnums,
  GIVEN_AMOUNT_RATE_DESCRIPTION,
  LEFTOVER_RATE_DESCRIPTION,
  TYPICAL_FEEDING_ITEMS,
} from "@/features/feeding-records/presentation/graphql";
import {
  foodProductEnums,
  foodProductRef,
  loadFoodProduct,
} from "@/features/food-products/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import {
  AppGraphqlError,
  invalidInputError,
  notFoundError,
  parseGraphqlInput,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import {
  householdRef,
  loadHousehold,
} from "@/features/households/presentation/graphql";
import {
  requireHousehold,
  type ViewerHousehold,
} from "@/features/households/presentation/graphqlAccess";
import {
  createFeedingPreset,
  deleteFeedingPreset,
  reorderFeedingPresets,
  type SaveFeedingPresetResult,
  updateFeedingPreset,
} from "../application/mutations";
import {
  feedingPresetFormSchema,
  feedingPresetOrderSchema,
  feedingPresetScreenFormSchema,
} from "../domain/schema";
import {
  type FeedingPresetItemSummary,
  getFeedingPresetRowForUser,
  listFeedingPresetItemSummaries,
  listFeedingPresetsByHouseholdIds,
} from "../infrastructure/queries";
import { toFeedingPresetFormValues } from "./formValues";

/** ごはんのプリセット。ログイン中のユーザーが所属する家のものだけを返す */
const feedingPresetRef = graphqlObjectRef<FeedingPreset>("FeedingPreset");

const feedingPresetItemRef =
  graphqlObjectRef<FeedingPresetItemSummary>("FeedingPresetItem");

/** 並べ替えの結果。並べ替えた家を持つ */
const reorderPayloadRef = graphqlObjectRef<ViewerHousehold>(
  "ReorderFeedingPresetsPayload",
);

const householdPresetsLoader = graphqlLoader<FeedingPreset[]>(
  async (householdIds, _args, { env }) =>
    Map.groupBy(
      await listFeedingPresetsByHouseholdIds(
        [...new Set(householdIds)],
        "arranged",
        env.DB,
      ),
      // 列は null にできるが、家で絞って読んだプリセットには必ず家がある
      (preset) => preset.householdId as string,
    ),
);

const presetItemsLoader = graphqlLoader<FeedingPresetItemSummary[]>(
  async (presetIds, _args, { env }) =>
    Map.groupBy(
      await listFeedingPresetItemSummaries([...new Set(presetIds)], env.DB),
      (item) => item.presetId,
    ),
);

/** ログイン中のユーザーが所属する家のプリセット。別の家のものは、存在しないものと区別しない */
async function requireFeedingPreset(
  { user, env }: GraphqlContext,
  id: string,
): Promise<FeedingPreset> {
  const preset = await getFeedingPresetRowForUser(user.id, id, env.DB);
  if (!preset) {
    throw notFoundError("プリセット");
  }
  return preset;
}

/** 1 つの家のプリセットの数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_FEEDING_PRESETS = 10;

export function defineFeedingPresetGraphql(builder: GraphqlBuilder) {
  const enums = feedingEnums(builder);

  builder.objectType(feedingPresetItemRef(builder), {
    description: "プリセットの商品ごとの量。量はどれも amountUnit の単位",
    fields: (t) => ({
      foodProductId: t.exposeID("foodProductId"),
      foodProductName: t.exposeString("foodProductName"),
      amountUnit: t.expose("amountUnit", {
        type: foodProductEnums(builder).amountUnit,
      }),
      foodProduct: t.field({
        type: foodProductRef(builder),
        nullable: true,
        resolve: ({ foodProductId }, _args, ctx) =>
          loadFoodProduct(ctx, foodProductId),
      }),
      givenAmountG: t.exposeFloat("givenAmountG", {
        nullable: true,
        description: "与える量。あいまいモードでは null",
      }),
      givenAmountLevel: t.expose("givenAmountLevel", {
        type: enums.givenAmountLevel,
        nullable: true,
        description: "厳格モードでは null",
      }),
      baseAmount: t.exposeFloat("baseAmount", {
        nullable: true,
        description: `${BASE_AMOUNT_DESCRIPTION}。厳格モードと、基準量のない古いプリセットでは null`,
      }),
    }),
  });

  builder.objectType(feedingPresetRef(builder), {
    description:
      "ごはんのプリセット。記録の画面で選ぶと、商品と与える量をまとめて入力できる",
    fields: (t) => ({
      id: t.exposeID("id"),
      household: t.field({
        type: householdRef(builder),
        description: "プリセットを管理する家。登録した後は変えられない",
        resolve: (preset, _args, ctx) => loadHousehold(ctx, preset.householdId),
      }),
      name: t.exposeString("name"),
      mode: t.expose("mode", { type: enums.mode }),
      givenAmountRate: t.exposeFloat("givenAmountRate", {
        nullable: true,
        description: `${GIVEN_AMOUNT_RATE_DESCRIPTION}。厳格モードと、増減率を持つ前のプリセットでは null`,
      }),
      leftoverRate: t.exposeFloat("leftoverRate", {
        nullable: true,
        description: `${LEFTOVER_RATE_DESCRIPTION}。厳格モードと、増減率を持つ前のプリセットでは null`,
      }),
      items: t.field({
        type: [feedingPresetItemRef(builder)],
        description: "商品と与える量。登録した順",
        complexity: { field: 1, multiplier: TYPICAL_FEEDING_ITEMS },
        resolve: async ({ id }, _args, ctx) =>
          (await presetItemsLoader(ctx, null).load(id)) ?? [],
      }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
    }),
  });

  builder.objectField(householdRef(builder), "feedingPresets", (t) =>
    t.field({
      type: [feedingPresetRef(builder)],
      description:
        "家のごはんのプリセット。reorderFeedingPresets で並べ替えた順。並べ替えた後に登録したものは先頭に、新しい順で並ぶ",
      complexity: { field: 1, multiplier: TYPICAL_FEEDING_PRESETS },
      resolve: async (household, _args, ctx) =>
        (await householdPresetsLoader(ctx, null).load(household.id)) ?? [],
    }),
  );

  builder.queryField("feedingPreset", (t) =>
    t.field({
      type: feedingPresetRef(builder),
      nullable: true,
      description:
        "ごはんのプリセット 1 件。存在しない・所属していない家のプリセットは、どちらも NOT_FOUND",
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, { id }, ctx) => requireFeedingPreset(ctx, id),
    }),
  );

  const FeedingPresetItemInput = builder.inputType("FeedingPresetItemInput", {
    description:
      "商品ごとの与える量。厳格モードでは givenAmountG が、あいまいモードでは givenAmountLevel・baseAmount が要る",
    fields: (t) => ({
      foodProductId: t.id({
        required: true,
        description: "プリセットの家の商品。保管庫の商品は選べない",
      }),
      givenAmountG: t.float({
        description: "与える量（商品の amountUnit の単位）",
      }),
      givenAmountLevel: t.field({ type: enums.givenAmountLevel }),
      baseAmount: t.float({ description: BASE_AMOUNT_DESCRIPTION }),
    }),
  });
  const givenAmountRateDescription = `${GIVEN_AMOUNT_RATE_DESCRIPTION}。0〜100`;
  const leftoverRateDescription = `${LEFTOVER_RATE_DESCRIPTION}。0〜50`;

  const CreateFeedingPresetInput = builder.inputType(
    "CreateFeedingPresetInput",
    {
      fields: (t) => ({
        householdId: t.id({
          required: true,
          description: "プリセットを管理する家。登録した後は変えられない",
        }),
        name: t.string({ required: true, description: "100 文字以内" }),
        mode: t.field({ type: enums.mode, required: true }),
        givenAmountRate: t.float({
          description: `${givenAmountRateDescription}。省略すると 5`,
        }),
        leftoverRate: t.float({
          description: `${leftoverRateDescription}。省略すると 5`,
        }),
        items: t.field({
          type: [FeedingPresetItemInput],
          required: true,
          description: "商品と与える量。1 つ以上",
        }),
      }),
    },
  );
  const UpdateFeedingPresetInput = builder.inputType(
    "UpdateFeedingPresetInput",
    {
      description: "省略した項目は変えない",
      fields: (t) => ({
        name: t.string({ description: "100 文字以内" }),
        mode: t.field({
          type: enums.mode,
          description: "変えるときは、items も新しい記録のしかたで指定する",
        }),
        givenAmountRate: t.float({ description: givenAmountRateDescription }),
        leftoverRate: t.float({ description: leftoverRateDescription }),
        items: t.field({
          type: [FeedingPresetItemInput],
          description: "指定すると、すべての明細を置き換える",
        }),
      }),
    },
  );
  const SaveFeedingPresetPayload = defineSavePayload(
    builder,
    "FeedingPreset",
    feedingPresetRef(builder),
    { field: "feedingPreset" },
  );

  builder.objectType(reorderPayloadRef(builder), {
    fields: (t) => ({
      household: t.field({
        type: householdRef(builder),
        description: "プリセットを並べ替えた家。feedingPresets は新しい順番",
        resolve: (household) => household,
      }),
    }),
  });

  builder.mutationFields((t) => ({
    createFeedingPreset: t.field({
      type: SaveFeedingPresetPayload,
      description: "家にごはんのプリセットを登録する",
      args: {
        input: t.arg({ type: CreateFeedingPresetInput, required: true }),
      },
      resolve: async (_root, { input }, ctx) => {
        const { householdId, ...values } = input;
        // 所属していない家の商品の状態（ない・保管庫にある）が、エラーの違いからわからないようにする
        const household = await requireHousehold(ctx, householdId);
        const id = requireSaved(
          await createFeedingPreset(
            ctx.user.id,
            household.id,
            parseGraphqlInput(feedingPresetScreenFormSchema, values),
            ctx.env.DB,
          ),
        );
        return { item: await requireFeedingPreset(ctx, id) };
      },
    }),
    updateFeedingPreset: t.field({
      type: SaveFeedingPresetPayload,
      description: "ごはんのプリセットを編集する",
      args: {
        id: t.arg.id({ required: true }),
        input: t.arg({ type: UpdateFeedingPresetInput, required: true }),
      },
      resolve: async (_root, { id, input }, ctx) => {
        const current = await requireFeedingPreset(ctx, id);
        const { items, ...values } = input;
        // 量を変えない編集では、基準量のない古いプリセットも、そのまま保存できるようにする
        const keepsAmounts = items === undefined && input.mode === undefined;
        const data = parseGraphqlInput(
          keepsAmounts
            ? feedingPresetFormSchema
            : feedingPresetScreenFormSchema,
          { ...values, items: items === null ? [] : items },
          toFeedingPresetFormValues(
            current,
            await listFeedingPresetItemSummaries([id], ctx.env.DB),
          ),
        );
        requireSaved(
          await updateFeedingPreset(ctx.user.id, id, data, ctx.env.DB),
        );
        return { item: await requireFeedingPreset(ctx, id) };
      },
    }),
    reorderFeedingPresets: t.field({
      type: reorderPayloadRef(builder),
      description:
        "家のごはんのプリセットを並べ替える。指定しなかったものは先頭に新しい順で並び、家にない ID は無視する",
      args: {
        householdId: t.arg.id({ required: true }),
        ids: t.arg.idList({
          required: true,
          description: "プリセットの ID。先頭に出すものから順に、すべて並べる",
        }),
      },
      resolve: async (_root, { householdId, ids }, ctx) => {
        const household = await requireHousehold(ctx, householdId);
        const order = parseGraphqlInput(feedingPresetOrderSchema, { ids });
        if (
          !(await reorderFeedingPresets(
            ctx.user.id,
            household.id,
            order.ids,
            ctx.env.DB,
          ))
        ) {
          throw notFoundError("プリセット");
        }
        return household;
      },
    }),
    deleteFeedingPreset: t.id({
      description:
        "ごはんのプリセットを削除し、その ID を返す。プリセットから記録したごはんの記録は残る",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        if (!(await deleteFeedingPreset(ctx.user.id, id, ctx.env.DB))) {
          throw notFoundError("プリセット");
        }
        return id;
      },
    }),
  }));
}

/** 保存したプリセットの ID を返す。保存できなければ、画面と同じ文言のエラーにする */
function requireSaved(saved: SaveFeedingPresetResult): string {
  if ("id" in saved) {
    return saved.id;
  }
  if ("householdError" in saved) {
    throw invalidInputError({ householdId: [saved.householdError] });
  }
  throw saved.field
    ? invalidInputError({ [saved.field]: [saved.error] })
    : new AppGraphqlError("NOT_FOUND", saved.error);
}
