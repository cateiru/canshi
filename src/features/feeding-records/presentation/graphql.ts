import type { RecordPageRequest } from "@/db/recordPages";
import {
  type Cat,
  FEEDING_MODES,
  type FeedingRecord,
  GIVEN_AMOUNT_LEVELS,
  LEFTOVER_LEVELS,
} from "@/db/schema";
import { catRef } from "@/features/cats/presentation/graphql";
import {
  requireCat,
  requireWritableCat,
} from "@/features/cats/presentation/graphqlAccess";
import {
  foodProductEnums,
  foodProductRef,
  loadFoodProduct,
} from "@/features/food-products/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlDefinition,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import {
  dateRangeArgs,
  TYPICAL_CHART_POINTS,
  toDateRange,
} from "@/features/graphql/presentation/dateRange";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import {
  AppGraphqlError,
  invalidInputError,
  notFoundError,
  parseGraphqlInput,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import {
  connectionArgs,
  connectionComplexity,
  defineConnectionType,
  toRecordPageRequest,
} from "@/features/graphql/presentation/pagination";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import { userActor } from "@/features/shared/recordActor";
import {
  createFeedingRecord,
  deleteFeedingRecord,
  type SaveFeedingRecordResult,
  updateFeedingRecord,
} from "../application/mutations";
import { hasFeedingEstimates, sumFeedingTotals } from "../domain/calculations";
import {
  feedingRecordFormSchema,
  feedingRecordScreenFormSchema,
} from "../domain/schema";
import {
  countFeedingRecords,
  type FeedingEstimateRecord,
  type FeedingRecordItemWithProduct,
  getFeedingRecordRowForCat,
  listFeedingEstimates,
  listFeedingRecordItemRows,
  listFeedingRecordItemsByRecordIds,
  listFeedingRecordPages,
  listRecentlyUsedFoodProductIds,
} from "../infrastructure/queries";
import { type FeedingChartPoint, toFeedingChartPoints } from "./chart";
import { toFeedingRecordFormValues } from "./formValues";

/** ごはんの記録。猫を参照できることを確かめた記録だけを返す */
const feedingRecordRef = graphqlObjectRef<FeedingRecord>("FeedingRecord");

const feedingRecordItemRef =
  graphqlObjectRef<FeedingRecordItemWithProduct>("FeedingRecordItem");

type FeedingTotals = ReturnType<typeof sumFeedingTotals>;

const feedingTotalsRef = graphqlObjectRef<FeedingTotals>("FeedingTotals");

const feedingChartPointRef =
  graphqlObjectRef<FeedingChartPoint>("FeedingChartPoint");

/** ごはんの記録とプリセットの両方で使う enum */
export const feedingEnums = graphqlDefinition((builder) => ({
  mode: builder.enumType("FeedingMode", {
    description:
      "量の記録のしかた。STRICT=厳格モード（量った量を記録する）、APPROXIMATE=あいまいモード（量を段階で記録し、商品ごとの基準量と増減率から推定する）",
    values: graphqlEnumValues(FEEDING_MODES),
  }),
  givenAmountLevel: builder.enumType("GivenAmountLevel", {
    description:
      "あいまいモードの与えた量。LESS=少なめ、NORMAL=普通（基準量のとおり）、MORE=多め",
    values: graphqlEnumValues(GIVEN_AMOUNT_LEVELS),
  }),
}));

/** 1 つの記録・プリセットの明細の数の目安（クエリの上限を数えるのに使う） */
export const TYPICAL_FEEDING_ITEMS = 3;

export const BASE_AMOUNT_DESCRIPTION =
  "あいまいモードの基準量。与えた量の「普通」にあたる量（商品の amountUnit の単位）";

export const GIVEN_AMOUNT_RATE_DESCRIPTION =
  "あいまいモードの、与えた量の増減率（%）。LESS は基準量からこの割合だけ少なく、MORE は多くする";

export const LEFTOVER_RATE_DESCRIPTION =
  "あいまいモードの、残した量の増減率（%）。LITTLE は与えた量のこの割合を残し、MOST はこの割合だけ食べたとする";

const recordPagesLoader = graphqlLoader(
  (catIds, page: RecordPageRequest, { env }) =>
    listFeedingRecordPages(catIds, page, env.DB),
);

const recordCountLoader = graphqlLoader((catIds, _args: null, { env }) =>
  countFeedingRecords(catIds, env.DB),
);

const recordItemsLoader = graphqlLoader<FeedingRecordItemWithProduct[]>(
  (recordIds, _args, { env }) =>
    listFeedingRecordItemsByRecordIds([...new Set(recordIds)], env.DB),
);

const estimatesLoader = graphqlLoader<
  FeedingEstimateRecord[],
  ReturnType<typeof toDateRange>
>((catIds, range, { env }) => listFeedingEstimates(catIds, range, env.DB));

const recentFoodProductIdsLoader = graphqlLoader<string[]>(
  (catIds, _args, { env }) => listRecentlyUsedFoodProductIds(catIds, env.DB),
);

async function loadItems(ctx: GraphqlContext, recordId: string) {
  return (await recordItemsLoader(ctx, null).load(recordId)) ?? [];
}

async function requireFeedingRecord(
  { env }: GraphqlContext,
  cat: Cat,
  id: string,
): Promise<FeedingRecord> {
  const record = await getFeedingRecordRowForCat(cat.id, id, env.DB);
  if (!record) {
    throw notFoundError("記録");
  }
  return record;
}

export function defineFeedingRecordGraphql(builder: GraphqlBuilder) {
  const enums = feedingEnums(builder);
  const LeftoverLevelEnum = builder.enumType("LeftoverLevel", {
    description:
      "あいまいモードの残した量。NONE=完食、LITTLE=少し残し、MOST=ほとんど残し",
    values: graphqlEnumValues(LEFTOVER_LEVELS),
  });

  builder.objectType(feedingTotalsRef(builder), {
    description: "ごはんの推定摂取量・カロリーの合計",
    fields: (t) => ({
      intakeG: t.exposeFloat("totalIntakeG", {
        nullable: true,
        description: "食べた量（g）。量の単位が G の商品がなければ null",
      }),
      intakeMl: t.exposeFloat("totalIntakeMl", {
        nullable: true,
        description: "飲んだ量（ml）。量の単位が ML の商品がなければ null",
      }),
      kcal: t.exposeFloat("totalKcal", {
        description: "カロリー。小数第一位まで",
      }),
    }),
  });

  builder.objectType(feedingRecordItemRef(builder), {
    description:
      "ごはんの記録の明細（商品ごとの量）。量はどれも amountUnit の単位",
    fields: (t) => ({
      id: t.exposeID("id"),
      foodProductId: t.exposeID("foodProductId"),
      foodProductName: t.exposeString("foodProductName"),
      amountUnit: t.expose("amountUnit", {
        type: foodProductEnums(builder).amountUnit,
      }),
      foodProduct: t.field({
        type: foodProductRef(builder),
        nullable: true,
        description:
          "商品。前にほかの家にいたねこの記録など、所属していない家の商品なら null",
        resolve: ({ foodProductId }, _args, ctx) =>
          loadFoodProduct(ctx, foodProductId),
      }),
      givenAmountG: t.exposeFloat("givenAmountG", {
        nullable: true,
        description: "与えた量。あいまいモードでは null",
      }),
      leftoverAmountG: t.exposeFloat("leftoverAmountG", {
        nullable: true,
        description: "残した量。あいまいモードでは null",
      }),
      givenAmountLevel: t.expose("givenAmountLevel", {
        type: enums.givenAmountLevel,
        nullable: true,
        description: "厳格モードでは null",
      }),
      leftoverLevel: t.expose("leftoverLevel", {
        type: LeftoverLevelEnum,
        nullable: true,
        description: "厳格モードでは null",
      }),
      baseAmount: t.exposeFloat("baseAmount", {
        nullable: true,
        description: `${BASE_AMOUNT_DESCRIPTION}。厳格モードと、基準量のない古い記録では null`,
      }),
      estimatedIntakeG: t.exposeFloat("estimatedIntakeG", {
        nullable: true,
        description: "推定摂取量。基準量のないあいまいモードの明細では null",
      }),
      estimatedKcal: t.exposeFloat("estimatedKcal", {
        nullable: true,
        description:
          "推定カロリー。記録したときの商品のカロリーで計算する。基準量のないあいまいモードの明細では null",
      }),
    }),
  });

  builder.objectType(feedingRecordRef(builder), {
    description: "ごはんの記録",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      occurredDate: t.field({
        type: "LocalDate",
        description: "記録日",
        resolve: ({ occurredAt }) => splitDateTimeUtc(occurredAt).date,
      }),
      occurredTime: t.field({
        type: "LocalTime",
        description: "記録時刻",
        resolve: ({ occurredAt }) => splitDateTimeUtc(occurredAt).time,
      }),
      mode: t.expose("mode", { type: enums.mode }),
      givenAmountRate: t.exposeFloat("givenAmountRate", {
        nullable: true,
        description: `${GIVEN_AMOUNT_RATE_DESCRIPTION}。厳格モードと、増減率を持つ前の記録では null`,
      }),
      leftoverRate: t.exposeFloat("leftoverRate", {
        nullable: true,
        description: `${LEFTOVER_RATE_DESCRIPTION}。厳格モードと、増減率を持つ前の記録では null`,
      }),
      items: t.field({
        type: [feedingRecordItemRef(builder)],
        description: "与えた商品。記録した順",
        complexity: { field: 1, multiplier: TYPICAL_FEEDING_ITEMS },
        resolve: ({ id }, _args, ctx) => loadItems(ctx, id),
      }),
      totals: t.field({
        type: feedingTotalsRef(builder),
        nullable: true,
        description: "この記録の合計。推定できない明細があれば null",
        resolve: async ({ id }, _args, ctx) => {
          const items = await loadItems(ctx, id);
          return hasFeedingEstimates(items) ? sumFeedingTotals(items) : null;
        },
      }),
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "feeding_record", id),
      }),
    }),
  });

  const FeedingRecordConnection = defineConnectionType(
    builder,
    "FeedingRecord",
    feedingRecordRef(builder),
  );

  builder.objectField(catRef(builder), "feedingRecords", (t) =>
    t.field({
      type: FeedingRecordConnection,
      description: "ごはんの記録。新しい順",
      args: connectionArgs(builder),
      complexity: connectionComplexity,
      resolve: async (cat, args, ctx) => {
        const page = await recordPagesLoader(
          ctx,
          toRecordPageRequest(args),
        ).load(cat.id);
        if (!page) {
          throw new Error("ごはんの記録のページを読めませんでした");
        }
        return {
          ...page,
          countTotal: async () =>
            (await recordCountLoader(ctx, null).load(cat.id)) ?? 0,
        };
      },
    }),
  );

  builder.objectType(feedingChartPointRef(builder), {
    description: "ごはんの 1 日分の合計",
    fields: (t) => ({
      date: t.field({
        type: "LocalDate",
        resolve: ({ occurredAtIso }) =>
          splitDateTimeUtc(new Date(occurredAtIso)).date,
      }),
      totals: t.field({
        type: feedingTotalsRef(builder),
        resolve: (point) => point,
      }),
    }),
  });

  builder.objectField(catRef(builder), "feedingChart", (t) =>
    t.field({
      type: [feedingChartPointRef(builder)],
      description:
        "ごはんの推移のグラフ。日ごとの合計を古い順に返す。推定できない明細のある記録は含めず、記録のない日は返さない",
      args: dateRangeArgs(builder),
      complexity: { field: 1, multiplier: TYPICAL_CHART_POINTS },
      resolve: async (cat, args, ctx) =>
        toFeedingChartPoints(
          (await estimatesLoader(ctx, toDateRange(args)).load(cat.id)) ?? [],
        ),
    }),
  );

  builder.objectField(catRef(builder), "recentFoodProducts", (t) =>
    t.field({
      type: [foodProductRef(builder)],
      description:
        "最近与えた商品。新しい順に 5 件まで。記録の画面で、はじめから選んでおくのに使う。保管庫の商品は含まない",
      complexity: { field: 1, multiplier: 5 },
      resolve: async (cat, _args, ctx) => {
        const ids =
          (await recentFoodProductIdsLoader(ctx, null).load(cat.id)) ?? [];
        const products = await Promise.all(
          ids.map((id) => loadFoodProduct(ctx, id)),
        );
        return products.filter((product) => product !== null);
      },
    }),
  );

  builder.queryField("feedingRecord", (t) =>
    t.field({
      type: feedingRecordRef(builder),
      nullable: true,
      description: "ごはんの記録 1 件。見つからなければ NOT_FOUND",
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { catId, id }, ctx) =>
        requireFeedingRecord(ctx, await requireCat(ctx, catId), id),
    }),
  );

  const FeedingRecordItemInput = builder.inputType("FeedingRecordItemInput", {
    description:
      "商品ごとの量。厳格モードでは givenAmountG・leftoverAmountG が、あいまいモードでは givenAmountLevel・leftoverLevel・baseAmount が要る",
    fields: (t) => ({
      foodProductId: t.id({
        required: true,
        description:
          "ねこの家の商品。保管庫の商品は選べない（編集する記録がもともと使っている商品は残せる）",
      }),
      givenAmountG: t.float({
        description: "与えた量（商品の amountUnit の単位）",
      }),
      leftoverAmountG: t.float({
        description: "残した量（商品の amountUnit の単位）。与えた量以下",
      }),
      givenAmountLevel: t.field({ type: enums.givenAmountLevel }),
      leftoverLevel: t.field({ type: LeftoverLevelEnum }),
      baseAmount: t.float({ description: BASE_AMOUNT_DESCRIPTION }),
    }),
  });
  const givenAmountRateDescription = `${GIVEN_AMOUNT_RATE_DESCRIPTION}。0〜100`;
  const leftoverRateDescription = `${LEFTOVER_RATE_DESCRIPTION}。0〜50`;

  const CreateFeedingRecordInput = builder.inputType(
    "CreateFeedingRecordInput",
    {
      fields: (t) => ({
        occurredDate: t.field({ type: "LocalDate", required: true }),
        occurredTime: t.field({ type: "LocalTime", required: true }),
        mode: t.field({ type: enums.mode, required: true }),
        givenAmountRate: t.float({
          description: `${givenAmountRateDescription}。省略すると 5`,
        }),
        leftoverRate: t.float({
          description: `${leftoverRateDescription}。省略すると 5`,
        }),
        items: t.field({
          type: [FeedingRecordItemInput],
          required: true,
          description: "与えた商品。1 つ以上",
        }),
        memo: t.string({ description: "500 文字以内" }),
      }),
    },
  );
  const UpdateFeedingRecordInput = builder.inputType(
    "UpdateFeedingRecordInput",
    {
      description:
        "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
      fields: (t) => ({
        occurredDate: t.field({ type: "LocalDate" }),
        occurredTime: t.field({ type: "LocalTime" }),
        mode: t.field({
          type: enums.mode,
          description: "変えるときは、items も新しい記録のしかたで指定する",
        }),
        givenAmountRate: t.float({ description: givenAmountRateDescription }),
        leftoverRate: t.float({ description: leftoverRateDescription }),
        items: t.field({
          type: [FeedingRecordItemInput],
          description: "指定すると、すべての明細を置き換える",
        }),
        memo: t.string({ description: "500 文字以内" }),
      }),
    },
  );
  const SaveFeedingRecordPayload = defineSavePayload(
    builder,
    "FeedingRecord",
    feedingRecordRef(builder),
  );

  builder.mutationFields((t) => ({
    createFeedingRecord: t.field({
      type: SaveFeedingRecordPayload,
      // null にならない項目が失敗すると、同じリクエストの後ろの書き込みが実行されない
      nullable: true,
      description:
        "ごはんの記録を追加する。今までにあげたごはんの記録なら、家のごはんの時間の通知も対応済みにする。" +
        "複数のねこにまとめて記録するときは、1 回のリクエストに別名を付けて並べる。失敗したねこだけが null になり、理由は errors に入る",
      args: {
        catId: t.arg.id({ required: true }),
        input: t.arg({ type: CreateFeedingRecordInput, required: true }),
      },
      resolve: async (_root, { catId, input }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        const id = requireSaved(
          await createFeedingRecord(
            cat,
            parseGraphqlInput(feedingRecordScreenFormSchema, input),
            userActor(ctx.user),
            ctx.env.DB,
          ),
        );
        return { item: await requireFeedingRecord(ctx, cat, id) };
      },
    }),
    updateFeedingRecord: t.field({
      type: SaveFeedingRecordPayload,
      description: "ごはんの記録を編集する",
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
        input: t.arg({ type: UpdateFeedingRecordInput, required: true }),
      },
      resolve: async (_root, { catId, id, input }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        const current = await requireFeedingRecord(ctx, cat, id);
        const { items, ...values } = input;
        // 量を変えない編集では、基準量のない古い記録も、そのまま保存できるようにする
        const keepsAmounts = items === undefined && input.mode === undefined;
        const data = parseGraphqlInput(
          keepsAmounts
            ? feedingRecordFormSchema
            : feedingRecordScreenFormSchema,
          { ...values, items: items === null ? [] : items },
          toFeedingRecordFormValues(
            current,
            await listFeedingRecordItemRows(id, ctx.env.DB),
          ),
        );
        requireSaved(
          await updateFeedingRecord(
            cat,
            id,
            data,
            userActor(ctx.user),
            ctx.env.DB,
          ),
        );
        return { item: await requireFeedingRecord(ctx, cat, id) };
      },
    }),
    deleteFeedingRecord: t.id({
      description: "ごはんの記録を削除し、その ID を返す",
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { catId, id }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        if (
          !(await deleteFeedingRecord(
            cat.id,
            id,
            userActor(ctx.user),
            ctx.env.DB,
          ))
        ) {
          throw notFoundError("記録");
        }
        return id;
      },
    }),
  }));
}

/** 保存した記録の ID を返す。保存できなければ、画面と同じ文言のエラーにする */
function requireSaved(saved: SaveFeedingRecordResult): string {
  if ("id" in saved) {
    return saved.id;
  }
  throw saved.field
    ? invalidInputError({ [saved.field]: [saved.error] })
    : new AppGraphqlError("CONFLICT", saved.error);
}
