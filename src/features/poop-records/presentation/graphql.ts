import {
  createPoopRecord,
  deletePoopRecord,
  updatePoopRecord,
} from "@/application/poop-records/mutations";
import { type PoopRecord, poopRecords } from "@/db/schema";
import { POOP_RECORD_MEDIA_TYPE } from "@/domain/poop-records/media";
import { poopRecordFormSchema } from "@/domain/poop-records/schema";
import { catRef } from "@/features/cats/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  defineCatRecord,
  defineCatRecordSave,
} from "@/features/graphql/presentation/catRecord";
import {
  dateRangeArgs,
  TYPICAL_CHART_POINTS,
  toDateRange,
} from "@/features/graphql/presentation/dateRange";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import {
  MEDIA_ASSET_IDS_INPUT,
  recordMediaField,
} from "@/features/media/presentation/graphql";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import {
  countPoopRecords,
  getPoopRecordForCat,
  listPoopChartRecords,
  listPoopRecordPages,
  type PoopChartRecord,
} from "@/infrastructure/poop-records/queries";
import { toPoopRecordFormValues } from "./formValues";

/*
 * うんちの記録の GraphQL。猫に属する記録を足すときの手本（`AGENTS.md` の「GraphQL」参照）
 */

/** うんちの記録。猫を参照できることを確かめた記録だけを返す */
export const poopRecordRef = graphqlObjectRef<PoopRecord>("PoopRecord");

const poopChartPointRef = graphqlObjectRef<PoopChartRecord>("PoopChartPoint");

const chartLoader = graphqlLoader<
  PoopChartRecord[],
  ReturnType<typeof toDateRange>
>((catIds, range, { env }) => listPoopChartRecords(catIds, range, env.DB));

export function definePoopRecordGraphql(builder: GraphqlBuilder) {
  const PoopConsistencyEnum = builder.enumType("PoopConsistency", {
    description: "状態。HARD=硬い、NORMAL=普通、SOFT=柔らかい、LIQUID=水様",
    values: graphqlEnumValues(poopRecords.consistency.enumValues),
  });

  builder.objectType(poopRecordRef(builder), {
    description: "うんちの記録",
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
      consistency: t.expose("consistency", { type: PoopConsistencyEnum }),
      amount: t.exposeString("amount", { nullable: true, description: "量" }),
      color: t.exposeString("color", { nullable: true, description: "色" }),
      hasBlood: t.exposeBoolean("hasBlood", {
        description: "血が混じっていた",
      }),
      hasForeignObject: t.exposeBoolean("hasForeignObject", {
        description: "異物が混じっていた",
      }),
      appetiteNote: t.exposeString("appetiteNote", {
        nullable: true,
        description: "食欲のメモ",
      }),
      energyNote: t.exposeString("energyNote", {
        nullable: true,
        description: "元気のメモ",
      }),
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      media: t.field(recordMediaField(builder, POOP_RECORD_MEDIA_TYPE)),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "poop_record", id),
      }),
    }),
  });

  const definition = {
    name: "PoopRecord",
    label: "うんちの記録",
    type: poopRecordRef(builder),
    get: getPoopRecordForCat,
  };
  defineCatRecord(builder, {
    ...definition,
    occurredAt: ({ occurredAt }) => occurredAt,
    listPages: listPoopRecordPages,
    count: countPoopRecords,
    remove: deletePoopRecord,
  });

  // 時間帯のグラフ。一覧とは別に、期間内の点をすべて返す
  builder.objectType(poopChartPointRef(builder), {
    description: "うんちの時間帯のグラフの 1 点",
    fields: (t) => ({
      recordId: t.exposeID("id"),
      date: t.field({
        type: "LocalDate",
        resolve: ({ occurredAt }) => splitDateTimeUtc(occurredAt).date,
      }),
      time: t.field({
        type: "LocalTime",
        resolve: ({ occurredAt }) => splitDateTimeUtc(occurredAt).time,
      }),
      consistency: t.expose("consistency", { type: PoopConsistencyEnum }),
    }),
  });
  builder.objectField(catRef(builder), "poopChart", (t) =>
    t.field({
      type: [poopChartPointRef(builder)],
      description: "うんちの時間帯のグラフ。期間内の記録を古い順に返す",
      args: dateRangeArgs(builder),
      complexity: { field: 1, multiplier: TYPICAL_CHART_POINTS },
      resolve: async (cat, args, ctx) =>
        (await chartLoader(ctx, toDateRange(args)).load(cat.id)) ?? [],
    }),
  );

  const CreatePoopRecordInput = builder.inputType("CreatePoopRecordInput", {
    fields: (t) => ({
      occurredDate: t.field({ type: "LocalDate", required: true }),
      occurredTime: t.field({ type: "LocalTime", required: true }),
      consistency: t.field({ type: PoopConsistencyEnum, required: true }),
      amount: t.string({ description: "50 文字以内" }),
      color: t.string({ description: "50 文字以内" }),
      hasBlood: t.boolean({ required: true, defaultValue: false }),
      hasForeignObject: t.boolean({ required: true, defaultValue: false }),
      appetiteNote: t.string({ description: "200 文字以内" }),
      energyNote: t.string({ description: "200 文字以内" }),
      memo: t.string({ description: "500 文字以内" }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  const UpdatePoopRecordInput = builder.inputType("UpdatePoopRecordInput", {
    description:
      "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
    fields: (t) => ({
      occurredDate: t.field({ type: "LocalDate" }),
      occurredTime: t.field({ type: "LocalTime" }),
      consistency: t.field({ type: PoopConsistencyEnum }),
      amount: t.string({ description: "50 文字以内" }),
      color: t.string({ description: "50 文字以内" }),
      hasBlood: t.boolean(),
      hasForeignObject: t.boolean(),
      appetiteNote: t.string({ description: "200 文字以内" }),
      energyNote: t.string({ description: "200 文字以内" }),
      memo: t.string({ description: "500 文字以内" }),
      mediaAssetIds: t.idList(MEDIA_ASSET_IDS_INPUT),
    }),
  });
  defineCatRecordSave(
    builder,
    {
      ...definition,
      api: true,
      schema: poopRecordFormSchema,
      toFormValues: toPoopRecordFormValues,
      create: ({ id: catId }, ...args) => createPoopRecord(catId, ...args),
      update: ({ id: catId }, ...args) => updatePoopRecord(catId, ...args),
      mediaType: POOP_RECORD_MEDIA_TYPE,
    },
    { create: CreatePoopRecordInput, update: UpdatePoopRecordInput },
  );
}
