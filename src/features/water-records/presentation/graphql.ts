import { type Cat, type WaterRecord, waterRecords } from "@/db/schema";
import { requireWritableCat } from "@/features/cats/presentation/graphqlAccess";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import { defineCatRecord } from "@/features/graphql/presentation/catRecord";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import {
  memorialCatError,
  notFoundError,
  parseGraphqlInput,
} from "@/features/graphql/presentation/errors";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import { userActor } from "@/features/shared/recordActor";
import {
  createWaterRecord,
  deleteWaterRecord,
  updateWaterRecord,
} from "../application/mutations";
import { waterRecordFormSchema } from "../domain/schema";
import {
  countWaterRecords,
  getWaterRecordForCat,
  listWaterRecordPages,
} from "../infrastructure/queries";
import { toWaterRecordFormValues } from "./formValues";

/*
 * 飲水の記録の GraphQL。作成・編集の結果を型で包むことを決める前に公開したため、記録をそのまま返す。
 * ほかの記録を足すときは、うんちの記録を手本にする（`AGENTS.md` の「GraphQL」参照）
 */

/** 飲水の記録。猫を参照できることを確かめた記録だけを返す */
export const waterRecordRef = graphqlObjectRef<WaterRecord>("WaterRecord");

/** 書き込んだ後の記録を読み直す。書き込みの直後に、ほかの人が削除していれば「見つからない」にする */
async function requireWaterRecord(
  { env }: GraphqlContext,
  cat: Cat,
  id: string,
): Promise<WaterRecord> {
  const record = await getWaterRecordForCat(cat.id, id, env.DB);
  if (!record) {
    throw notFoundError("記録");
  }
  return record;
}

export function defineWaterRecordGraphql(builder: GraphqlBuilder) {
  const MeasurementMethodEnum = builder.enumType("WaterMeasurementMethod", {
    description: "測定方法。MEASURING_CUP=計量カップ、SCALE=秤、VISUAL=目視",
    values: graphqlEnumValues(waterRecords.measurementMethod.enumValues),
  });
  const SubjectiveAmountEnum = builder.enumType("WaterSubjectiveAmount", {
    description: "主観評価。MORE=多い、USUAL=いつも通り、LESS=少ない",
    values: graphqlEnumValues(waterRecords.subjectiveAmount.enumValues),
  });

  builder.objectType(waterRecordRef(builder), {
    description: "飲水の記録",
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
      measurementMethod: t.expose("measurementMethod", {
        type: MeasurementMethodEnum,
      }),
      suppliedAmountMl: t.exposeFloat("suppliedAmountMl", {
        description: "給水量（ml）",
      }),
      remainingAmountMl: t.exposeFloat("remainingAmountMl", {
        nullable: true,
        description: "残量（ml）",
      }),
      estimatedIntakeMl: t.exposeFloat("estimatedIntakeMl", {
        nullable: true,
        description:
          "推定飲水量（ml）。残量がなければ null。hasSpill が true なら参考値",
      }),
      hasSpill: t.exposeBoolean("hasSpill", { description: "こぼれがあった" }),
      wasWaterChanged: t.exposeBoolean("wasWaterChanged", {
        description: "水を交換した",
      }),
      subjectiveAmount: t.expose("subjectiveAmount", {
        type: SubjectiveAmountEnum,
        nullable: true,
      }),
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "water_record", id),
      }),
    }),
  });

  defineCatRecord(builder, {
    name: "WaterRecord",
    label: "飲水の記録",
    type: waterRecordRef(builder),
    occurredAt: ({ occurredAt }) => occurredAt,
    get: getWaterRecordForCat,
    listPages: listWaterRecordPages,
    count: countWaterRecords,
    remove: deleteWaterRecord,
  });

  const CreateWaterRecordInput = builder.inputType("CreateWaterRecordInput", {
    fields: (t) => ({
      occurredDate: t.field({ type: "LocalDate", required: true }),
      occurredTime: t.field({ type: "LocalTime", required: true }),
      measurementMethod: t.field({
        type: MeasurementMethodEnum,
        required: true,
      }),
      suppliedAmountMl: t.float({ required: true }),
      remainingAmountMl: t.float(),
      hasSpill: t.boolean({ required: true, defaultValue: false }),
      wasWaterChanged: t.boolean({ required: true, defaultValue: false }),
      subjectiveAmount: t.field({ type: SubjectiveAmountEnum }),
      memo: t.string(),
    }),
  });

  // 省略した項目を空にすると、後から記録の項目を足したときに、それを知らない古い版のアプリが
  // 編集するだけで消してしまう。そのため、指定した項目だけを変える
  const UpdateWaterRecordInput = builder.inputType("UpdateWaterRecordInput", {
    description:
      "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
    fields: (t) => ({
      occurredDate: t.field({ type: "LocalDate" }),
      occurredTime: t.field({ type: "LocalTime" }),
      measurementMethod: t.field({ type: MeasurementMethodEnum }),
      suppliedAmountMl: t.float(),
      remainingAmountMl: t.float(),
      hasSpill: t.boolean(),
      wasWaterChanged: t.boolean(),
      subjectiveAmount: t.field({ type: SubjectiveAmountEnum }),
      memo: t.string(),
    }),
  });

  builder.mutationFields((t) => ({
    createWaterRecord: t.field({
      type: waterRecordRef(builder),
      description: "飲水の記録を追加する",
      args: {
        catId: t.arg.id({ required: true }),
        input: t.arg({ type: CreateWaterRecordInput, required: true }),
      },
      resolve: async (_root, { catId, input }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        const data = parseGraphqlInput(waterRecordFormSchema, input);
        const id = await createWaterRecord(
          cat.id,
          data,
          userActor(ctx.user),
          ctx.env.DB,
        );
        // 確かめた後に、ほかの人が猫をメモリーへ移したとき
        if (id === null) {
          throw memorialCatError();
        }
        return requireWaterRecord(ctx, cat, id);
      },
    }),
    updateWaterRecord: t.field({
      type: waterRecordRef(builder),
      description: "飲水の記録を編集する",
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
        input: t.arg({ type: UpdateWaterRecordInput, required: true }),
      },
      resolve: async (_root, { catId, id, input }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        const current = await requireWaterRecord(ctx, cat, id);
        const data = parseGraphqlInput(
          waterRecordFormSchema,
          input,
          toWaterRecordFormValues(current),
        );
        if (
          !(await updateWaterRecord(
            cat.id,
            id,
            data,
            userActor(ctx.user),
            ctx.env.DB,
          ))
        ) {
          throw notFoundError("記録");
        }
        return requireWaterRecord(ctx, cat, id);
      },
    }),
  }));
}
