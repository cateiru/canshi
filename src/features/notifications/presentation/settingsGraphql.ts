import { saveCatNotificationSettings } from "@/application/notifications/settingsUpsert";
import type { CleaningTarget, NotificationSettings } from "@/db/schema";
import { toCatNotificationSettingsInput } from "@/domain/notifications/notificationSettings";
import {
  type CatNotificationSettingsFormInput,
  catNotificationSettingsFormSchema,
} from "@/domain/notifications/settingsSchema";
import { catRef } from "@/features/cats/presentation/graphql";
import { requireWritableCat } from "@/features/cats/presentation/graphqlAccess";
import {
  cleaningTargetRef,
  loadCleaningTargets,
} from "@/features/cleaning/presentation/targetGraphql";
import { mergeFormValues } from "@/features/external-access/presentation/operations/formValues";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  invalidInputError,
  parseGraphqlInput,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { listCleaningTargets } from "@/infrastructure/cleaning/targetQueries";
import {
  getResolvedSettingsForCat,
  listNotificationSettingsByCatIds,
  resolveNotificationSettings,
} from "@/infrastructure/notifications/queries";

type CleaningTargetSettingItem = { target: CleaningTarget; enabled: boolean };

/** 猫の通知の設定。参照できることを確かめた猫のものだけを返す */
type CatNotificationSettings = CatNotificationSettingsFormInput & {
  cleaningTargets: CleaningTargetSettingItem[];
};

const settingsRef = graphqlObjectRef<CatNotificationSettings>(
  "CatNotificationSettings",
);
const cleaningTargetSettingRef = graphqlObjectRef<CleaningTargetSettingItem>(
  "CleaningTargetNotificationSetting",
);

const settingsRowsLoader = graphqlLoader<NotificationSettings[]>(
  async (catIds, _args, { env }) =>
    Map.groupBy(
      await listNotificationSettingsByCatIds(catIds, env.DB),
      ({ catId }) => catId,
    ),
);

const DESCRIPTIONS = {
  birthdayYearlyEnabled: "誕生日に通知するか",
  birthdayHalfYearEnabled: "生後半年ごとの節目に通知するか",
  daysMilestoneEnabled: "生後 100 日ごとの節目に通知するか",
  shampooElapsedEnabled: "前回のシャンプーから時間がたったときに通知するか",
  shampooElapsedMonths: "前回のシャンプーから何か月たったら通知するか。1 以上",
  weightMeasurementEnabled: "前回の体重測定から時間がたったときに通知するか",
  weightMeasurementDays: "前回の体重測定から何日たったら通知するか。1 以上",
  symptomOngoingEnabled: "解消していない症状が続いているかを、確認するか",
} as const satisfies Record<keyof CatNotificationSettingsFormInput, string>;

export function defineCatNotificationSettingsGraphql(builder: GraphqlBuilder) {
  builder.objectType(cleaningTargetSettingRef(builder), {
    description: "掃除対象ごとの通知の設定",
    fields: (t) => ({
      cleaningTarget: t.field({
        type: cleaningTargetRef(builder),
        resolve: ({ target }) => target,
      }),
      enabled: t.exposeBoolean("enabled", {
        description: "次回の予定日に通知するか",
      }),
    }),
  });

  builder.objectType(settingsRef(builder), {
    description: "ねこごとの通知の設定。設定したことがなければ、既定の値",
    fields: (t) => ({
      birthdayYearlyEnabled: t.exposeBoolean("birthdayYearlyEnabled", {
        description: DESCRIPTIONS.birthdayYearlyEnabled,
      }),
      birthdayHalfYearEnabled: t.exposeBoolean("birthdayHalfYearEnabled", {
        description: DESCRIPTIONS.birthdayHalfYearEnabled,
      }),
      daysMilestoneEnabled: t.exposeBoolean("daysMilestoneEnabled", {
        description: DESCRIPTIONS.daysMilestoneEnabled,
      }),
      shampooElapsedEnabled: t.exposeBoolean("shampooElapsedEnabled", {
        description: DESCRIPTIONS.shampooElapsedEnabled,
      }),
      shampooElapsedMonths: t.exposeInt("shampooElapsedMonths", {
        description: DESCRIPTIONS.shampooElapsedMonths,
      }),
      weightMeasurementEnabled: t.exposeBoolean("weightMeasurementEnabled", {
        description: DESCRIPTIONS.weightMeasurementEnabled,
      }),
      weightMeasurementDays: t.exposeInt("weightMeasurementDays", {
        description: DESCRIPTIONS.weightMeasurementDays,
      }),
      symptomOngoingEnabled: t.exposeBoolean("symptomOngoingEnabled", {
        description: DESCRIPTIONS.symptomOngoingEnabled,
      }),
      cleaningTargets: t.field({
        type: [cleaningTargetSettingRef(builder)],
        description: "掃除対象ごとの設定。追加した順",
        resolve: ({ cleaningTargets }) => cleaningTargets,
      }),
    }),
  });

  builder.objectField(catRef(builder), "notificationSettings", (t) =>
    t.field({
      type: settingsRef(builder),
      description:
        "通知の設定。メモリーへ移したねこにも残っているが、通知は届かない",
      resolve: async ({ id }, _args, ctx) => {
        const [rows, targets] = await Promise.all([
          settingsRowsLoader(ctx, null).load(id),
          loadCleaningTargets(ctx, id),
        ]);
        const settings = resolveNotificationSettings(
          rows ?? [],
          targets.map((target) => target.id),
        );
        return {
          ...toCatNotificationSettingsInput(settings),
          cleaningTargets: targets.map((target) => ({
            target,
            enabled: settings.cleaningDue.get(target.id)?.isEnabled ?? true,
          })),
        };
      },
    }),
  );

  const CleaningTargetSettingInput = builder.inputType(
    "CleaningTargetNotificationSettingInput",
    {
      fields: (t) => ({
        cleaningTargetId: t.id({ required: true }),
        enabled: t.boolean({ required: true }),
      }),
    },
  );
  const SettingsInput = builder.inputType(
    "UpdateCatNotificationSettingsInput",
    {
      description: "省略した項目は変えない",
      fields: (t) => ({
        birthdayYearlyEnabled: t.boolean({
          description: DESCRIPTIONS.birthdayYearlyEnabled,
        }),
        birthdayHalfYearEnabled: t.boolean({
          description: DESCRIPTIONS.birthdayHalfYearEnabled,
        }),
        daysMilestoneEnabled: t.boolean({
          description: DESCRIPTIONS.daysMilestoneEnabled,
        }),
        shampooElapsedEnabled: t.boolean({
          description: DESCRIPTIONS.shampooElapsedEnabled,
        }),
        shampooElapsedMonths: t.int({
          description: DESCRIPTIONS.shampooElapsedMonths,
        }),
        weightMeasurementEnabled: t.boolean({
          description: DESCRIPTIONS.weightMeasurementEnabled,
        }),
        weightMeasurementDays: t.int({
          description: DESCRIPTIONS.weightMeasurementDays,
        }),
        symptomOngoingEnabled: t.boolean({
          description: DESCRIPTIONS.symptomOngoingEnabled,
        }),
        cleaningTargets: t.field({
          type: [CleaningTargetSettingInput],
          description: "変更する掃除対象だけを指定する",
        }),
      }),
    },
  );

  builder.mutationField("updateCatNotificationSettings", (t) =>
    t.field({
      directives: { api: {} },
      type: defineSavePayload(
        builder,
        "CatNotificationSettings",
        catRef(builder),
        { field: "cat" },
      ),
      description: "ねこごとの通知の設定を変える",
      args: {
        catId: t.arg.id({ required: true }),
        input: t.arg({ type: SettingsInput, required: true }),
      },
      resolve: async (_root, { catId, input }, ctx) => {
        const cat = await requireWritableCat(ctx, catId);
        const targets = await listCleaningTargets(catId, ctx.env.DB);
        const current = await getResolvedSettingsForCat(
          catId,
          targets.map(({ id }) => id),
          ctx.env.DB,
        );
        const { cleaningTargets, ...values } = input;
        const data = parseGraphqlInput(
          catNotificationSettingsFormSchema,
          values,
          mergeFormValues({}, toCatNotificationSettingsInput(current)),
        );
        const enabledById = new Map(
          cleaningTargets?.map(({ cleaningTargetId, enabled }) => [
            cleaningTargetId,
            enabled,
          ]),
        );
        const targetIds = new Set(targets.map(({ id }) => id));
        if ([...enabledById.keys()].some((id) => !targetIds.has(id))) {
          throw invalidInputError({
            cleaningTargets: ["掃除対象が見つかりませんでした"],
          });
        }
        await saveCatNotificationSettings(
          catId,
          targets.map(({ id }) => ({
            id,
            isEnabled:
              enabledById.get(id) ??
              current.cleaningDue.get(id)?.isEnabled ??
              true,
          })),
          data,
          ctx.env.DB,
        );
        return { item: cat };
      },
    }),
  );
}
