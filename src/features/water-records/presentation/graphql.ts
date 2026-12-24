import type { RecordPageRequest } from "@/db/recordPages";
import { type Cat, type WaterRecord, waterRecords } from "@/db/schema";
import { catRef } from "@/features/cats/presentation/graphql";
import {
  requireCat,
  requireWritableCat,
} from "@/features/cats/presentation/graphqlAccess";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import {
  memorialCatError,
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
 * 飲水の記録の GraphQL。ほかの記録を足すときの手本（`AGENTS.md` の「GraphQL」参照）
 */

/** 飲水の記録。猫を参照できることを確かめた記録だけを返す */
const waterRecordRef = graphqlObjectRef<WaterRecord>("WaterRecord");

const waterRecordPagesLoader = graphqlLoader(
  (catIds, page: RecordPageRequest, { env }) =>
    listWaterRecordPages(catIds, page, env.DB),
);

const waterRecordCountLoader = graphqlLoader((catIds, _args: null, { env }) =>
  countWaterRecords(catIds, env.DB),
);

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

  const WaterRecordConnection = defineConnectionType(
    builder,
    "WaterRecord",
    waterRecordRef(builder),
  );

  builder.objectField(catRef(builder), "waterRecords", (t) =>
    t.field({
      type: WaterRecordConnection,
      description: "飲水の記録。新しい順",
      args: connectionArgs(builder),
      complexity: connectionComplexity,
      resolve: async (cat, args, ctx) => {
        const page = await waterRecordPagesLoader(
          ctx,
          toRecordPageRequest(args),
        ).load(cat.id);
        if (!page) {
          throw new Error("飲水の記録のページを読めませんでした");
        }
        return {
          ...page,
          countTotal: async () =>
            (await waterRecordCountLoader(ctx, null).load(cat.id)) ?? 0,
        };
      },
    }),
  );

  builder.queryField("waterRecord", (t) =>
    t.field({
      type: waterRecordRef(builder),
      nullable: true,
      description: "飲水の記録 1 件。見つからなければ NOT_FOUND",
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { catId, id }, ctx) =>
        requireWaterRecord(ctx, await requireCat(ctx, catId), id),
    }),
  );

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
    deleteWaterRecord: t.id({
      description: "飲水の記録を削除し、その ID を返す",
      args: {
        catId: t.arg.id({ required: true }),
        id: t.arg.id({ required: true }),
      },
      resolve: async (_root, { catId, id }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        if (
          !(await deleteWaterRecord(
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
