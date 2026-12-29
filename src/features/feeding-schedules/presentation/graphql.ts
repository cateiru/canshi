import {
  createFeedingSchedule,
  deleteFeedingSchedule,
  type FeedingScheduleMutationResult,
  updateFeedingScheduleNotify,
} from "@/application/feeding-schedules/mutations";
import type { FeedingSchedule } from "@/db/schema";
import {
  feedingScheduleFormSchema,
  feedingScheduleNotifyFormSchema,
} from "@/domain/feeding-schedules/schema";
import { toCheckboxValue } from "@/features/external-access/presentation/operations/formValues";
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
import { requireHousehold } from "@/features/households/presentation/graphqlAccess";
import {
  getFeedingScheduleByTime,
  getFeedingScheduleForUser,
  listFeedingSchedulesByHouseholdIds,
} from "@/infrastructure/feeding-schedules/queries";

/** 家のごはんの時間。ログイン中のユーザーが所属する家のものだけを返す */
const feedingScheduleRef = graphqlObjectRef<FeedingSchedule>("FeedingSchedule");

const householdSchedulesLoader = graphqlLoader<FeedingSchedule[]>(
  async (householdIds, _args, { env }) =>
    Map.groupBy(
      await listFeedingSchedulesByHouseholdIds(
        [...new Set(householdIds)],
        env.DB,
      ),
      (schedule) => schedule.householdId,
    ),
);

/** ログイン中のユーザーが所属する家のごはんの時間。別の家のものは、存在しないものと区別しない */
async function requireFeedingSchedule(
  { user, env }: GraphqlContext,
  id: string,
): Promise<FeedingSchedule> {
  const schedule = await getFeedingScheduleForUser(user.id, id, env.DB);
  if (!schedule) {
    throw notFoundError("ごはんの時間");
  }
  return schedule;
}

/** 保存できなければ、画面と同じ文言のエラーにする */
function requireOk(result: FeedingScheduleMutationResult) {
  if (!result.ok) {
    throw result.field
      ? invalidInputError({ [result.field]: [result.error] })
      : new AppGraphqlError("CONFLICT", result.error);
  }
}

const NOTIFY_AT_TIME_DESCRIPTION =
  "時間になったときに、家のメンバーへお知らせする";
const REMIND_DESCRIPTION =
  "時間を過ぎてもごはんの記録がないときに、家のメンバーへ確認のお知らせをする";

export function defineFeedingScheduleGraphql(builder: GraphqlBuilder) {
  builder.objectType(feedingScheduleRef(builder), {
    description: "家のごはんの時間",
    fields: (t) => ({
      id: t.exposeID("id"),
      household: t.field({
        type: householdRef(builder),
        resolve: (schedule, _args, ctx) =>
          loadHousehold(ctx, schedule.householdId),
      }),
      time: t.expose("time", {
        type: "LocalTime",
        description: "時刻（日本時間）",
      }),
      notifyAtTime: t.exposeBoolean("notifyAtTime", {
        description: NOTIFY_AT_TIME_DESCRIPTION,
      }),
      remindIfNotRecorded: t.exposeBoolean("remindIfNotRecorded", {
        description: REMIND_DESCRIPTION,
      }),
    }),
  });

  builder.objectField(householdRef(builder), "feedingSchedules", (t) =>
    t.field({
      type: [feedingScheduleRef(builder)],
      description: "家のごはんの時間。時刻順",
      complexity: { field: 1, multiplier: 5 },
      resolve: async (household, _args, ctx) =>
        (await householdSchedulesLoader(ctx, null).load(household.id)) ?? [],
    }),
  );

  const CreateFeedingScheduleInput = builder.inputType(
    "CreateFeedingScheduleInput",
    {
      fields: (t) => ({
        householdId: t.id({ required: true }),
        time: t.field({
          type: "LocalTime",
          required: true,
          description: "15 分刻みの時刻。同じ家に同じ時刻は 1 つだけ",
        }),
        notifyAtTime: t.boolean({
          required: true,
          defaultValue: true,
          description: NOTIFY_AT_TIME_DESCRIPTION,
        }),
        remindIfNotRecorded: t.boolean({
          required: true,
          defaultValue: true,
          description: REMIND_DESCRIPTION,
        }),
      }),
    },
  );
  const UpdateFeedingScheduleInput = builder.inputType(
    "UpdateFeedingScheduleInput",
    {
      description:
        "省略した項目は変えない。時刻は変えられないため、変えるときは削除して追加し直す",
      fields: (t) => ({
        notifyAtTime: t.boolean({ description: NOTIFY_AT_TIME_DESCRIPTION }),
        remindIfNotRecorded: t.boolean({ description: REMIND_DESCRIPTION }),
      }),
    },
  );
  const SaveFeedingSchedulePayload = defineSavePayload(
    builder,
    "FeedingSchedule",
    feedingScheduleRef(builder),
    { field: "feedingSchedule" },
  );

  builder.mutationFields((t) => ({
    createFeedingSchedule: t.field({
      type: SaveFeedingSchedulePayload,
      directives: { api: {} },
      description:
        "家にごはんの時間を追加する。家のメンバーなら誰でも追加できる",
      args: {
        input: t.arg({ type: CreateFeedingScheduleInput, required: true }),
      },
      resolve: async (_root, { input }, ctx) => {
        const { householdId, ...values } = input;
        await requireHousehold(ctx, householdId);
        const data = parseGraphqlInput(feedingScheduleFormSchema, values);
        requireOk(
          await createFeedingSchedule(
            householdId,
            ctx.user.id,
            data,
            ctx.env.DB,
          ),
        );
        const created = await getFeedingScheduleByTime(
          householdId,
          data.time,
          ctx.env.DB,
        );
        // 追加した直後に、家のほかのメンバーが削除したとき
        if (!created) {
          throw notFoundError("ごはんの時間");
        }
        return { item: created };
      },
    }),
    updateFeedingSchedule: t.field({
      type: SaveFeedingSchedulePayload,
      directives: { api: {} },
      description:
        "ごはんの時間のお知らせの設定を変える。オフにした種類の、まだ対応していないお知らせは無視にする",
      args: {
        id: t.arg.id({ required: true }),
        input: t.arg({ type: UpdateFeedingScheduleInput, required: true }),
      },
      resolve: async (_root, { id, input }, ctx) => {
        const current = await requireFeedingSchedule(ctx, id);
        const data = parseGraphqlInput(feedingScheduleNotifyFormSchema, input, {
          notifyAtTime: toCheckboxValue(current.notifyAtTime),
          remindIfNotRecorded: toCheckboxValue(current.remindIfNotRecorded),
        });
        requireOk(
          await updateFeedingScheduleNotify(
            current.householdId,
            ctx.user.id,
            id,
            data,
            ctx.env.DB,
          ),
        );
        return { item: await requireFeedingSchedule(ctx, id) };
      },
    }),
    deleteFeedingSchedule: t.id({
      directives: { api: {} },
      description:
        "ごはんの時間を削除し、その ID を返す。この時間の、まだ対応していないお知らせは無視にする",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        const { householdId } = await requireFeedingSchedule(ctx, id);
        requireOk(
          await deleteFeedingSchedule(householdId, ctx.user.id, id, ctx.env.DB),
        );
        return id;
      },
    }),
  }));
}
