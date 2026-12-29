import {
  createWeightRecord,
  deleteWeightRecord,
  updateWeightRecord,
} from "@/application/weight-records/mutations";
import { type WeightRecord, weightRecords } from "@/db/schema";
import { weightRecordFormSchema } from "@/domain/weight-records/schema";
import { catRef } from "@/features/cats/presentation/graphql";
import type { FormValues } from "@/features/external-access/presentation/operations/formValues";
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
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import {
  countWeightRecords,
  getWeightRecordForCat,
  listWeightChartRecords,
  listWeightRecordPages,
  type WeightChartRecord,
} from "@/infrastructure/weight-records/queries";
import { toWeightRecordFormValues } from "./formValues";

/** 体重の記録。猫を参照できることを確かめた記録だけを返す */
export const weightRecordRef = graphqlObjectRef<WeightRecord>("WeightRecord");

const weightChartPointRef =
  graphqlObjectRef<WeightChartRecord>("WeightChartPoint");

const chartLoader = graphqlLoader<
  WeightChartRecord[],
  ReturnType<typeof toDateRange>
>((catIds, range, { env }) => listWeightChartRecords(catIds, range, env.DB));

const BCS_DESCRIPTION =
  "ボディコンディションスコア（1〜5）。1=痩せ、2=やや痩せ、3=理想体重、4=やや肥満、5=肥満";
const COMBINED_WEIGHT_DESCRIPTION =
  "ねこを抱えて量った、人間を含んだ体重（kg）。AUTO のとき必須";
const HUMAN_WEIGHT_DESCRIPTION = "人間だけの体重（kg）。AUTO のとき必須";

export function defineWeightRecordGraphql(builder: GraphqlBuilder) {
  const WeightInputMethodEnum = builder.enumType("WeightInputMethod", {
    description:
      "量り方。AUTO=ねこを抱えて量り、人間だけの体重との差をねこの体重にする、DIRECT=ねこの体重をそのまま記録する",
    values: graphqlEnumValues(weightRecords.inputMethod.enumValues),
  });

  builder.objectType(weightRecordRef(builder), {
    description: "体重の記録",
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
      inputMethod: t.expose("inputMethod", { type: WeightInputMethodEnum }),
      catWeightKg: t.exposeFloat("catWeightKg", {
        description: "ねこの体重（kg）。AUTO では、保存するときに差を求める",
      }),
      combinedWeightKg: t.exposeFloat("combinedWeightKg", {
        nullable: true,
        description: "人間を含んだ体重（kg）",
      }),
      humanWeightKg: t.exposeFloat("humanWeightKg", {
        nullable: true,
        description: "人間だけの体重（kg）",
      }),
      bcs: t.exposeInt("bcs", {
        nullable: true,
        description: `${BCS_DESCRIPTION}。null は未評価`,
      }),
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "weight_record", id),
      }),
    }),
  });

  const definition = {
    name: "WeightRecord",
    label: "体重の記録",
    type: weightRecordRef(builder),
    get: getWeightRecordForCat,
  };
  defineCatRecord(builder, {
    ...definition,
    occurredAt: ({ occurredAt }) => occurredAt,
    listPages: listWeightRecordPages,
    count: countWeightRecords,
    remove: deleteWeightRecord,
  });

  // 体重のグラフ。一覧とは別に、期間内の点をすべて返す
  builder.objectType(weightChartPointRef(builder), {
    description: "体重のグラフの 1 点",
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
      catWeightKg: t.exposeFloat("catWeightKg", {
        description: "ねこの体重（kg）",
      }),
    }),
  });
  builder.objectField(catRef(builder), "weightChart", (t) =>
    t.field({
      type: [weightChartPointRef(builder)],
      description: "体重のグラフ。期間内の記録を古い順に返す",
      args: dateRangeArgs(builder),
      complexity: { field: 1, multiplier: TYPICAL_CHART_POINTS },
      resolve: async (cat, args, ctx) =>
        (await chartLoader(ctx, toDateRange(args)).load(cat.id)) ?? [],
    }),
  );

  const CreateWeightRecordInput = builder.inputType("CreateWeightRecordInput", {
    fields: (t) => ({
      occurredDate: t.field({ type: "LocalDate", required: true }),
      occurredTime: t.field({ type: "LocalTime", required: true }),
      inputMethod: t.field({ type: WeightInputMethodEnum, required: true }),
      catWeightKg: t.float({
        description: "ねこの体重（kg）。DIRECT のとき必須で、AUTO では使わない",
      }),
      combinedWeightKg: t.float({ description: COMBINED_WEIGHT_DESCRIPTION }),
      humanWeightKg: t.float({ description: HUMAN_WEIGHT_DESCRIPTION }),
      bcs: t.int({ description: BCS_DESCRIPTION }),
      memo: t.string({ description: "500 文字以内" }),
    }),
  });
  const UpdateWeightRecordInput = builder.inputType("UpdateWeightRecordInput", {
    description:
      "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
    fields: (t) => ({
      occurredDate: t.field({ type: "LocalDate" }),
      occurredTime: t.field({ type: "LocalTime" }),
      inputMethod: t.field({ type: WeightInputMethodEnum }),
      catWeightKg: t.float({
        description:
          "ねこの体重（kg）。inputMethod を省略してこれを指定すると DIRECT になり、人間の体重は、一緒に指定しなければ空にする",
      }),
      combinedWeightKg: t.float({ description: COMBINED_WEIGHT_DESCRIPTION }),
      humanWeightKg: t.float({ description: HUMAN_WEIGHT_DESCRIPTION }),
      bcs: t.int({ description: BCS_DESCRIPTION }),
      memo: t.string({ description: "500 文字以内" }),
    }),
  });
  defineCatRecordSave(
    builder,
    {
      ...definition,
      api: true,
      schema: weightRecordFormSchema,
      toFormValues: (record, input) => ({
        ...toWeightRecordFormValues(record),
        ...(input.catWeightKg !== undefined && input.inputMethod === undefined
          ? DIRECT_FORM_VALUES
          : {}),
      }),
      create: ({ id: catId }, ...args) => createWeightRecord(catId, ...args),
      update: ({ id: catId }, ...args) => updateWeightRecord(catId, ...args),
    },
    { create: CreateWeightRecordInput, update: UpdateWeightRecordInput },
  );
}

/** ねこの体重だけを変えるときの値。人間の体重は、ねこの体重と合わなくなるため空にする */
const DIRECT_FORM_VALUES: FormValues = {
  inputMethod: "direct",
  combinedWeightKg: "",
  humanWeightKg: "",
};
