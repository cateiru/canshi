import {
  createCleaningTarget,
  deleteCleaningTarget,
  updateCleaningTarget,
} from "@/application/cleaning/targetMutations";
import { type CleaningTarget, cleaningTargets } from "@/db/schema";
import {
  calculateNextDueAt,
  isCleaningOverdue,
} from "@/domain/cleaning/calculations";
import { CLEANING_TARGET_PRESETS } from "@/domain/cleaning/presets";
import { cleaningTargetFormSchema } from "@/domain/cleaning/targetSchema";
import { catRef } from "@/features/cats/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  defineCatRecordItem,
  defineCatRecordSave,
} from "@/features/graphql/presentation/catRecord";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { getNaiveUtcNow, splitDateTimeUtc } from "@/features/shared/datetime";
import { listLastCleanedAt } from "@/infrastructure/cleaning/recordQueries";
import {
  getCleaningTargetForCat,
  listCleaningTargetsByCatIds,
  listCleaningTargetsByIds,
} from "@/infrastructure/cleaning/targetQueries";
import { toCleaningTargetFormValues } from "./formValues";

/** 掃除対象。猫を参照できることを確かめたものだけを返す */
export const cleaningTargetRef =
  graphqlObjectRef<CleaningTarget>("CleaningTarget");

const presetRef = graphqlObjectRef<(typeof CLEANING_TARGET_PRESETS)[number]>(
  "CleaningTargetPreset",
);

const catTargetsLoader = graphqlLoader<CleaningTarget[]>(
  async (catIds, _args, { env }) =>
    Map.groupBy(
      await listCleaningTargetsByCatIds(catIds, env.DB),
      ({ catId }) => catId,
    ),
);

/** 猫の掃除対象を読む。参照できることを確かめた猫の ID だけを渡すこと */
export async function loadCleaningTargets(
  ctx: GraphqlContext,
  catId: string,
): Promise<CleaningTarget[]> {
  return (await catTargetsLoader(ctx, null).load(catId)) ?? [];
}

const targetLoader = graphqlLoader<CleaningTarget>((ids, _args, { env }) =>
  listCleaningTargetsByIds(ids, env.DB),
);

/** 記録の掃除対象を読む。猫を参照できることを確かめた記録が持つ ID だけを渡すこと */
export async function loadCleaningTarget(
  ctx: GraphqlContext,
  id: string,
): Promise<CleaningTarget> {
  const target = await targetLoader(ctx, null).load(id);
  if (!target) {
    // 記録は、掃除対象と一緒に削除する
    throw new Error("記録の掃除対象を読めませんでした");
  }
  return target;
}

const lastCleanedLoader = graphqlLoader<Date>((targetIds, _args, { env }) =>
  listLastCleanedAt(targetIds, env.DB),
);

async function loadLastCleanedAt(
  ctx: GraphqlContext,
  { id }: CleaningTarget,
): Promise<Date | null> {
  return (await lastCleanedLoader(ctx, null).load(id)) ?? null;
}

async function loadNextDueAt(
  ctx: GraphqlContext,
  target: CleaningTarget,
): Promise<Date | null> {
  return calculateNextDueAt(
    await loadLastCleanedAt(ctx, target),
    target.frequencyValue,
    target.frequencyUnit,
    target.notifyTime,
  );
}

const dateOf = (at: Date | null) => at && splitDateTimeUtc(at).date;
const timeOf = (at: Date | null) => at && splitDateTimeUtc(at).time;

const NAME_DESCRIPTION = "50 文字以内";
const FREQUENCY_VALUE_DESCRIPTION =
  "掃除の頻度。frequencyUnit と合わせて「7 日ごと」のようになる。1 以上";
const NOTIFY_TIME_DESCRIPTION =
  "通知する時刻。15 分刻み。null なら 18:00 に通知する";
const IS_ACTIVE_DESCRIPTION =
  "掃除を記録・通知するか。false にすると、これまでの記録だけを読める";

export function defineCleaningTargetGraphql(builder: GraphqlBuilder) {
  const CleaningFrequencyUnitEnum = builder.enumType("CleaningFrequencyUnit", {
    description: "掃除の頻度の単位。DAYS は日ごと、MONTHS は月ごと",
    values: graphqlEnumValues(cleaningTargets.frequencyUnit.enumValues),
  });

  builder.objectType(cleaningTargetRef(builder), {
    description: "掃除対象（猫砂など）",
    fields: (t) => ({
      id: t.exposeID("id"),
      catId: t.exposeID("catId"),
      name: t.exposeString("name"),
      frequencyValue: t.exposeInt("frequencyValue", {
        description: "掃除の頻度。frequencyUnit と合わせて使う",
      }),
      frequencyUnit: t.expose("frequencyUnit", {
        type: CleaningFrequencyUnitEnum,
      }),
      notifyTime: t.expose("notifyTime", {
        type: "LocalTime",
        nullable: true,
        description: NOTIFY_TIME_DESCRIPTION,
      }),
      isActive: t.exposeBoolean("isActive", {
        description: IS_ACTIVE_DESCRIPTION,
      }),
      lastPerformedDate: t.field({
        type: "LocalDate",
        nullable: true,
        description: "前回の実施日。まだ記録がなければ null",
        resolve: async (target, _args, ctx) =>
          dateOf(await loadLastCleanedAt(ctx, target)),
      }),
      lastPerformedTime: t.field({
        type: "LocalTime",
        nullable: true,
        description: "前回の実施時刻",
        resolve: async (target, _args, ctx) =>
          timeOf(await loadLastCleanedAt(ctx, target)),
      }),
      nextDueDate: t.field({
        type: "LocalDate",
        nullable: true,
        description:
          "次回の予定日。前回の実施日から頻度の分だけ後。まだ記録がなければ null",
        resolve: async (target, _args, ctx) =>
          dateOf(await loadNextDueAt(ctx, target)),
      }),
      nextDueTime: t.field({
        type: "LocalTime",
        nullable: true,
        description: "次回の予定時刻。notifyTime があれば、その時刻",
        resolve: async (target, _args, ctx) =>
          timeOf(await loadNextDueAt(ctx, target)),
      }),
      isOverdue: t.boolean({
        description: "次回の予定を過ぎているか",
        resolve: async (target, _args, ctx) =>
          isCleaningOverdue(await loadNextDueAt(ctx, target), getNaiveUtcNow()),
      }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
    }),
  });

  builder.objectField(catRef(builder), "cleaningTargets", (t) =>
    t.field({
      type: [cleaningTargetRef(builder)],
      description: "掃除対象。追加した順",
      resolve: ({ id }, _args, ctx) => loadCleaningTargets(ctx, id),
    }),
  );

  builder.objectType(presetRef(builder), {
    description: "掃除対象のひな形",
    fields: (t) => ({
      name: t.exposeString("name"),
      frequencyValue: t.exposeInt("frequencyValue"),
      frequencyUnit: t.expose("frequencyUnit", {
        type: CleaningFrequencyUnitEnum,
      }),
    }),
  });
  builder.queryField("cleaningTargetPresets", (t) =>
    t.field({
      type: [presetRef(builder)],
      description:
        "はじめて使うときに提案する掃除対象のひな形。選んだら、その値で createCleaningTarget を呼ぶ",
      resolve: () => [...CLEANING_TARGET_PRESETS],
    }),
  );

  const definition = {
    name: "CleaningTarget",
    label: "掃除対象",
    notFoundLabel: "掃除対象",
    type: cleaningTargetRef(builder),
    get: getCleaningTargetForCat,
  };
  defineCatRecordItem(builder, {
    ...definition,
    deleteDescription:
      "掃除対象を、これまでの記録・通知ごと削除し、その ID を返す。記録を残すときは、updateCleaningTarget で isActive を false にする",
    remove: async (catId, id, _actor, d1) => {
      const target = await getCleaningTargetForCat(catId, id, d1);
      if (target) {
        await deleteCleaningTarget(catId, id, d1);
      }
      return target !== null;
    },
  });

  const CreateCleaningTargetInput = builder.inputType(
    "CreateCleaningTargetInput",
    {
      fields: (t) => ({
        name: t.string({ required: true, description: NAME_DESCRIPTION }),
        frequencyValue: t.int({
          required: true,
          description: FREQUENCY_VALUE_DESCRIPTION,
        }),
        frequencyUnit: t.field({
          type: CleaningFrequencyUnitEnum,
          required: true,
        }),
        notifyTime: t.field({
          type: "LocalTime",
          description: NOTIFY_TIME_DESCRIPTION,
        }),
        isActive: t.boolean({
          required: true,
          defaultValue: true,
          description: IS_ACTIVE_DESCRIPTION,
        }),
      }),
    },
  );
  const UpdateCleaningTargetInput = builder.inputType(
    "UpdateCleaningTargetInput",
    {
      description:
        "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
      fields: (t) => ({
        name: t.string({ description: NAME_DESCRIPTION }),
        frequencyValue: t.int({ description: FREQUENCY_VALUE_DESCRIPTION }),
        frequencyUnit: t.field({ type: CleaningFrequencyUnitEnum }),
        notifyTime: t.field({
          type: "LocalTime",
          description: NOTIFY_TIME_DESCRIPTION,
        }),
        isActive: t.boolean({ description: IS_ACTIVE_DESCRIPTION }),
      }),
    },
  );
  defineCatRecordSave(
    builder,
    {
      ...definition,
      schema: cleaningTargetFormSchema,
      toFormValues: toCleaningTargetFormValues,
      create: ({ id: catId }, data, _actor, d1) =>
        createCleaningTarget(catId, data, d1),
      update: ({ id: catId }, id, data, _actor, d1) =>
        updateCleaningTarget(catId, id, data, d1),
    },
    { create: CreateCleaningTargetInput, update: UpdateCleaningTargetInput },
  );
}
