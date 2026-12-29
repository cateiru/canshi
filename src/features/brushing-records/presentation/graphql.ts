import {
  createBrushingRecord,
  deleteBrushingRecord,
  updateBrushingRecord,
} from "@/application/brushing-records/mutations";
import { BRUSHING_SHED_AMOUNTS, type BrushingRecord } from "@/db/schema";
import {
  BRUSHING_DURATION_MAX_MINUTES,
  brushingRecordFormSchema,
} from "@/domain/brushing-records/schema";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  defineCatRecord,
  defineCatRecordSave,
} from "@/features/graphql/presentation/catRecord";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import {
  countBrushingRecords,
  getBrushingRecordForCat,
  listBrushingRecordPages,
} from "@/infrastructure/brushing-records/queries";
import { toBrushingRecordFormValues } from "./formValues";

/** ブラッシングの記録。猫を参照できることを確かめた記録だけを返す */
export const brushingRecordRef =
  graphqlObjectRef<BrushingRecord>("BrushingRecord");

const DURATION_DESCRIPTION = `ブラッシングにかけた時間（分）。1〜${BRUSHING_DURATION_MAX_MINUTES}`;

export function defineBrushingRecordGraphql(builder: GraphqlBuilder) {
  const BrushingShedAmountEnum = builder.enumType("BrushingShedAmount", {
    description: "抜け毛の量。LESS は少ない、USUAL はいつも通り、MORE は多い",
    values: graphqlEnumValues(BRUSHING_SHED_AMOUNTS),
  });

  builder.objectType(brushingRecordRef(builder), {
    description: "ブラッシングの記録",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      performedDate: t.field({
        type: "LocalDate",
        description: "実施日",
        resolve: ({ performedAt }) => splitDateTimeUtc(performedAt).date,
      }),
      performedTime: t.field({
        type: "LocalTime",
        description: "実施時刻",
        resolve: ({ performedAt }) => splitDateTimeUtc(performedAt).time,
      }),
      durationMinutes: t.exposeInt("durationMinutes", {
        nullable: true,
        description: "ブラッシングにかけた時間（分）",
      }),
      shedAmount: t.expose("shedAmount", {
        type: BrushingShedAmountEnum,
        nullable: true,
        description: "抜け毛の量",
      }),
      hasMats: t.exposeBoolean("hasMats", {
        description: "毛玉・もつれがあった",
      }),
      hasSkinIssue: t.exposeBoolean("hasSkinIssue", {
        description: "皮膚の異常（赤み・フケ・かさぶたなど）があった",
      }),
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "brushing_record", id),
      }),
    }),
  });

  const definition = {
    name: "BrushingRecord",
    label: "ブラッシングの記録",
    type: brushingRecordRef(builder),
    get: getBrushingRecordForCat,
  };
  defineCatRecord(builder, {
    ...definition,
    occurredAt: ({ performedAt }) => performedAt,
    listPages: listBrushingRecordPages,
    count: countBrushingRecords,
    remove: deleteBrushingRecord,
  });

  const CreateBrushingRecordInput = builder.inputType(
    "CreateBrushingRecordInput",
    {
      fields: (t) => ({
        performedDate: t.field({ type: "LocalDate", required: true }),
        performedTime: t.field({ type: "LocalTime", required: true }),
        durationMinutes: t.int({ description: DURATION_DESCRIPTION }),
        shedAmount: t.field({ type: BrushingShedAmountEnum }),
        hasMats: t.boolean({ required: true, defaultValue: false }),
        hasSkinIssue: t.boolean({ required: true, defaultValue: false }),
        memo: t.string({ description: "500 文字以内" }),
      }),
    },
  );
  const UpdateBrushingRecordInput = builder.inputType(
    "UpdateBrushingRecordInput",
    {
      description:
        "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
      fields: (t) => ({
        performedDate: t.field({ type: "LocalDate" }),
        performedTime: t.field({ type: "LocalTime" }),
        durationMinutes: t.int({ description: DURATION_DESCRIPTION }),
        shedAmount: t.field({ type: BrushingShedAmountEnum }),
        hasMats: t.boolean(),
        hasSkinIssue: t.boolean(),
        memo: t.string({ description: "500 文字以内" }),
      }),
    },
  );
  defineCatRecordSave(
    builder,
    {
      ...definition,
      api: true,
      schema: brushingRecordFormSchema,
      toFormValues: toBrushingRecordFormValues,
      create: ({ id: catId }, ...args) => createBrushingRecord(catId, ...args),
      update: ({ id: catId }, ...args) => updateBrushingRecord(catId, ...args),
    },
    { create: CreateBrushingRecordInput, update: UpdateBrushingRecordInput },
  );
}
