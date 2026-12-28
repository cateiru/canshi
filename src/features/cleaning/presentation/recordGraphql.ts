import { z } from "zod";
import type { CleaningRecord, RecordActor } from "@/db/schema";
import { requireWritableCat } from "@/features/cats/presentation/graphqlAccess";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  defineCatRecordItem,
  defineCatRecordSave,
  defineRecordConnection,
} from "@/features/graphql/presentation/catRecord";
import {
  dateRangeArgs,
  TYPICAL_CHART_POINTS,
  toDateRange,
} from "@/features/graphql/presentation/dateRange";
import {
  invalidInputError,
  notFoundError,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import {
  loadRecordContributions,
  recordContributionsRef,
} from "@/features/record-contributors/presentation/graphql";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import { userActor } from "@/features/shared/recordActor";
import {
  createCleaningRecord,
  createCleaningRecordNow,
  deleteCleaningRecord,
  updateCleaningRecord,
} from "../application/recordMutations";
import { cleaningRecordFormSchema } from "../domain/recordSchema";
import {
  countCleaningRecords,
  getCleaningRecordForCat,
  listCleaningRecordPages,
  listCleaningTimes,
} from "../infrastructure/recordQueries";
import { toCleaningRecordFormValues } from "./formValues";
import {
  type CleaningRecordCalendarDatum,
  toCleaningRecordCalendarData,
} from "./recordChart";
import { cleaningTargetRef, loadCleaningTarget } from "./targetGraphql";

/** 掃除の記録。猫を参照できることを確かめたものだけを返す */
export const cleaningRecordRef =
  graphqlObjectRef<CleaningRecord>("CleaningRecord");

const calendarDayRef = graphqlObjectRef<CleaningRecordCalendarDatum>(
  "CleaningCalendarDay",
);

const cleaningTimesLoader = graphqlLoader<
  Pick<CleaningRecord, "performedAt">[],
  ReturnType<typeof toDateRange>
>((targetIds, range, { env }) => listCleaningTimes(targetIds, range, env.DB));

const recordInputSchema = cleaningRecordFormSchema.extend({
  cleaningTargetId: z.string(),
});

const TARGET_DESCRIPTION =
  "掃除対象。有効なもの（isActive）に限る。追加した後は変えられない";

/** 掃除対象が、別の猫のもの・無効なもの・ないものだったときのエラー */
function targetNotFoundError() {
  return invalidInputError({
    cleaningTargetId: ["掃除対象が見つかりませんでした"],
  });
}

export function defineCleaningRecordGraphql(builder: GraphqlBuilder) {
  builder.objectType(cleaningRecordRef(builder), {
    description: "掃除の記録",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      cleaningTargetId: t.exposeID("cleaningTargetId"),
      cleaningTarget: t.field({
        type: cleaningTargetRef(builder),
        resolve: ({ cleaningTargetId }, _args, ctx) =>
          loadCleaningTarget(ctx, cleaningTargetId),
      }),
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
      memo: t.exposeString("memo", { nullable: true, description: "備考" }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
      contributions: t.field({
        type: recordContributionsRef(builder),
        resolve: ({ id }, _args, ctx) =>
          loadRecordContributions(ctx, "cleaning_record", id),
      }),
    }),
  });

  const definition = {
    name: "CleaningRecord",
    label: "掃除の記録",
    type: cleaningRecordRef(builder),
    get: getCleaningRecordForCat,
  };
  defineRecordConnection(builder, cleaningTargetRef(builder), "records", {
    ...definition,
    occurredAt: ({ performedAt }) => performedAt,
    listPages: listCleaningRecordPages,
    count: countCleaningRecords,
  });
  defineCatRecordItem(builder, { ...definition, remove: removeRecord });

  // 実施日のカレンダー。一覧とは別に、期間内の日をすべて返す
  builder.objectType(calendarDayRef(builder), {
    description: "掃除した日と、その日の回数",
    fields: (t) => ({
      date: t.expose("day", { type: "LocalDate" }),
      count: t.exposeInt("value", { description: "掃除の回数" }),
    }),
  });
  builder.objectField(cleaningTargetRef(builder), "calendar", (t) =>
    t.field({
      type: [calendarDayRef(builder)],
      description: "実施日のカレンダー。期間内の掃除した日だけを古い順に返す",
      args: dateRangeArgs(builder),
      complexity: { field: 1, multiplier: TYPICAL_CHART_POINTS },
      resolve: async ({ id }, args, ctx) =>
        toCleaningRecordCalendarData(
          (await cleaningTimesLoader(ctx, toDateRange(args)).load(id)) ?? [],
        ),
    }),
  );

  const CreateCleaningRecordInput = builder.inputType(
    "CreateCleaningRecordInput",
    {
      fields: (t) => ({
        cleaningTargetId: t.id({
          required: true,
          description: TARGET_DESCRIPTION,
        }),
        performedDate: t.field({ type: "LocalDate", required: true }),
        performedTime: t.field({ type: "LocalTime", required: true }),
        memo: t.string({ description: "500 文字以内" }),
      }),
    },
  );
  const UpdateCleaningRecordInput = builder.inputType(
    "UpdateCleaningRecordInput",
    {
      description:
        "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
      fields: (t) => ({
        performedDate: t.field({ type: "LocalDate" }),
        performedTime: t.field({ type: "LocalTime" }),
        memo: t.string({ description: "500 文字以内" }),
      }),
    },
  );
  const SaveCleaningRecordPayload = defineCatRecordSave(
    builder,
    {
      ...definition,
      schema: recordInputSchema,
      toFormValues: (record) => ({
        ...toCleaningRecordFormValues(record),
        cleaningTargetId: record.cleaningTargetId,
      }),
      async create({ id: catId }, { cleaningTargetId, ...data }, actor, d1) {
        const id = await createCleaningRecord(
          catId,
          cleaningTargetId,
          data,
          actor,
          d1,
        );
        if (!id) {
          throw targetNotFoundError();
        }
        return id;
      },
      update: ({ id: catId }, id, { cleaningTargetId, ...data }, actor, d1) =>
        updateCleaningRecord(catId, cleaningTargetId, id, data, actor, d1),
    },
    { create: CreateCleaningRecordInput, update: UpdateCleaningRecordInput },
  );

  builder.mutationField("createCleaningRecordNow", (t) =>
    t.field({
      type: SaveCleaningRecordPayload,
      description: "今の日時で、掃除の記録を追加する（「今すぐ掃除した」）",
      args: {
        catId: t.arg.id({ required: true }),
        cleaningTargetId: t.arg.id({
          required: true,
          description: TARGET_DESCRIPTION,
        }),
      },
      resolve: async (_root, { catId, cleaningTargetId }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        const id = await createCleaningRecordNow(
          cat.id,
          cleaningTargetId,
          userActor(ctx.user),
          ctx.env.DB,
        );
        if (!id) {
          throw targetNotFoundError();
        }
        const item = await getCleaningRecordForCat(cat.id, id, ctx.env.DB);
        if (!item) {
          throw notFoundError("記録");
        }
        return { item };
      },
    }),
  );
}

async function removeRecord(
  catId: string,
  id: string,
  actor: RecordActor,
  d1: D1Database,
): Promise<boolean> {
  const record = await getCleaningRecordForCat(catId, id, d1);
  return (
    record !== null &&
    (await deleteCleaningRecord(catId, record.cleaningTargetId, id, actor, d1))
  );
}
