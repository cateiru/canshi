import { generateNotifications } from "@/application/notifications/generate";
import {
  dismissNotification,
  markCleaningNotificationDone,
  markNotificationDone,
  markNotificationsRead,
  resolveSymptomNotification,
  snoozeNotification,
} from "@/application/notifications/mutations";
import { NOTIFICATION_KINDS, type Notification } from "@/db/schema";
import { MAX_SNOOZE_DAYS, snoozeUntil } from "@/domain/notifications/snooze";
import { isNotificationPending } from "@/domain/notifications/status";
import { requireCat } from "@/features/cats/presentation/graphqlAccess";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import {
  AppGraphqlError,
  invalidInputError,
  notFoundError,
} from "@/features/graphql/presentation/errors";
import {
  connectionArgs,
  connectionComplexity,
  defineConnectionType,
  toRecordPageRequest,
} from "@/features/graphql/presentation/pagination";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { splitDateTimeUtc } from "@/features/shared/datetime";
import { viewerRef } from "@/features/users/presentation/graphql";
import {
  countNotifications,
  countUnreadNotifications,
  listNotificationPage,
  listNotificationsForUser,
  type NotificationState,
  notificationSortedAt,
} from "@/infrastructure/notifications/queries";
import {
  CLEANING_TARGET_INACTIVE_MESSAGE,
  NOTIFIED_SYMPTOM_NOT_FOUND_MESSAGE,
} from "./messages";

/** ログイン中のユーザーが参照できる通知（所属する家の猫・家についてのものと、本人宛てのもの） */
const notificationRef = graphqlObjectRef<Notification>("Notification");

/** リクエストごとの、通知を作る処理 */
const generations = new WeakMap<GraphqlContext, Promise<void>>();

/**
 * 画面の通知センターと同じく、スケジュール実行を待たずに最新の通知を作る。
 * 1 回のリクエストで何か所から読んでも、1 回だけ作る
 */
function generateOnce(ctx: GraphqlContext): Promise<void> {
  const generation =
    generations.get(ctx) ?? generateNotifications(new Date(), ctx.env.DB);
  generations.set(ctx, generation);
  return generation;
}

/** 同じリクエストで未対応の一覧も読むなら、通知を作り終えるまで待つ。件数を一覧とそろえるため */
async function waitForGeneration(ctx: GraphqlContext): Promise<void> {
  // 並んだ項目のリゾルバーは続けて呼ばれるため、一覧の項目が後ろにあっても、ここまでに作り始めている
  await Promise.resolve();
  await generations.get(ctx);
}

async function requireNotification(
  { user, env }: GraphqlContext,
  id: string,
): Promise<Notification> {
  const [notification] = await listNotificationsForUser(user.id, [id], env.DB);
  if (!notification) {
    throw notFoundError("通知");
  }
  return notification;
}

export function defineNotificationGraphql(builder: GraphqlBuilder) {
  const NotificationKindEnum = builder.enumType("NotificationKind", {
    description:
      "通知の種類。BIRTHDAY_YEARLY は誕生日、BIRTHDAY_HALF_YEAR は半年ごとの節目、DAYS_MILESTONE は生後 100 日ごとの節目、" +
      "SHAMPOO_ELAPSED はシャンプーの時期、WEIGHT_MEASUREMENT は体重測定の時期、CLEANING_DUE は掃除の予定、" +
      "SYMPTOM_ONGOING は症状が続いているかの確認、FEEDING_TIME はごはんの時間、FEEDING_NOT_RECORDED はごはんの記録がないときの確認、" +
      "INQUIRY_REPLIED はお問い合わせへの返信、ANNOUNCEMENT は運営からのお知らせ",
    values: graphqlEnumValues(NOTIFICATION_KINDS),
  });
  const NotificationStatusEnum = builder.enumType("NotificationStatus", {
    description:
      "通知の状態。PENDING は未対応、SNOOZED は延期中（snoozedUntil になると PENDING になる）、DONE は完了、DISMISSED は無視",
    values: graphqlEnumValues(["pending", "snoozed", "done", "dismissed"]),
  });

  builder.objectType(notificationRef(builder), {
    description: "通知センターに出す通知",
    fields: (t) => ({
      id: t.exposeID("id"),
      kind: t.expose("kind", { type: NotificationKindEnum }),
      catId: t.exposeID("catId", {
        nullable: true,
        description: "ねこについての通知の、ねこの ID",
      }),
      householdId: t.exposeID("householdId", {
        nullable: true,
        description: "家についての通知（ごはんの時間など）の、家の ID",
      }),
      referenceId: t.exposeID("referenceId", {
        nullable: true,
        description:
          "通知のもとになったものの ID。CLEANING_DUE は掃除対象、SYMPTOM_ONGOING は症状、" +
          "FEEDING_TIME・FEEDING_NOT_RECORDED はごはんの時間、INQUIRY_REPLIED はお問い合わせ、ANNOUNCEMENT はお知らせ。" +
          "ほかの種類では null。削除されて、もう読めないこともある",
      }),
      title: t.exposeString("title"),
      body: t.exposeString("body"),
      url: t.exposeString("url", {
        description:
          "通知から開く Web の画面のパス（/ から始まる）。アプリでは、kind と catId・householdId・referenceId から画面を選ぶ",
      }),
      dueDate: t.field({
        type: "LocalDate",
        description: "対応する日。通知センターに表示する日付",
        resolve: ({ dueAt }) => splitDateTimeUtc(dueAt).date,
      }),
      status: t.field({
        type: NotificationStatusEnum,
        resolve: (notification) =>
          isNotificationPending(notification, new Date())
            ? "pending"
            : notification.status,
      }),
      snoozedUntil: t.expose("snoozedUntil", {
        type: "DateTime",
        nullable: true,
        description: "延期した日時。延期したことがなければ null",
      }),
      isRead: t.boolean({
        description: "既読か。延期すると未読に戻る",
        resolve: ({ readAt }) => readAt !== null,
      }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
    }),
  });

  // 並べる日時が違うため、カーソルを取り違えないよう、一覧の型も分ける
  const defineList = (
    state: NotificationState,
    fieldName: string,
    description: string,
  ) => {
    const connection = defineConnectionType(
      builder,
      state === "pending" ? "PendingNotification" : "ResolvedNotification",
      notificationRef(builder),
      (notification) => notificationSortedAt(state, notification),
    );
    builder.objectField(viewerRef(builder), fieldName, (t) =>
      t.field({
        type: connection,
        description,
        args: {
          ...connectionArgs(builder),
          catId: t.arg.id({
            description:
              "ねこで絞り込む。家についての通知・本人宛ての通知は含めない",
          }),
        },
        complexity: connectionComplexity,
        resolve: async (viewer, { catId, ...args }, ctx) => {
          const page = toRecordPageRequest(args);
          await Promise.all([
            catId == null ? null : requireCat(ctx, catId),
            // 続きのページを読むときは、読んでいる途中で増えないよう作らない
            state === "pending" && !page.cursor ? generateOnce(ctx) : null,
          ]);
          const now = new Date();
          const filter = { userId: viewer.id, catId: catId ?? undefined };
          return {
            ...(await listNotificationPage(
              state,
              now,
              filter,
              page,
              ctx.env.DB,
            )),
            countTotal: () =>
              countNotifications(state, now, filter, ctx.env.DB),
          };
        },
      }),
    );
  };
  defineList(
    "pending",
    "pendingNotifications",
    "未対応の通知。延期した通知も、その日時になると入る。対応する日の新しい順",
  );
  defineList(
    "resolved",
    "resolvedNotifications",
    "対応済み（完了・無視）の通知。直近に対応した順",
  );

  builder.objectField(viewerRef(builder), "unreadNotificationCount", (t) =>
    t.int({
      description: "未対応の通知のうち、未読の件数",
      resolve: async ({ id }, _args, ctx) => {
        await waitForGeneration(ctx);
        return countUnreadNotifications(new Date(), id, ctx.env.DB);
      },
    }),
  );

  const payload = defineSavePayload(
    builder,
    "Notification",
    notificationRef(builder),
    { field: "notification" },
  );

  /** 通知 1 件の操作を足す。操作の後の通知を返す */
  const defineAction = (
    name: string,
    description: string,
    run: (ctx: GraphqlContext, id: string) => Promise<void>,
  ) => {
    builder.mutationField(name, (t) =>
      t.field({
        type: payload,
        description,
        args: { id: t.arg.id({ required: true }) },
        resolve: async (_root, { id }, ctx) => {
          await requireNotification(ctx, id);
          await run(ctx, id);
          return { item: await requireNotification(ctx, id) };
        },
      }),
    );
  };

  defineAction(
    "markNotificationDone",
    "通知を完了にする。SYMPTOM_ONGOING では「まだ続いている」、お祝いの通知では「おめでとう」にあたる",
    ({ user, env }, id) => markNotificationDone(user.id, id, env.DB),
  );
  defineAction("dismissNotification", "通知を無視する", ({ user, env }, id) =>
    dismissNotification(user.id, id, env.DB),
  );
  defineAction(
    "markCleaningNotificationDone",
    "掃除の通知（CLEANING_DUE）を完了にし、その掃除対象に、今掃除した記録を追加する。完了済みの通知では、記録を追加しない",
    async ({ user, env }, id) => {
      switch (await markCleaningNotificationDone(user.id, id, env.DB)) {
        case "done":
          return;
        case "not-found":
          throw notFoundError("通知");
        case "target-inactive":
          throw new AppGraphqlError(
            "CONFLICT",
            CLEANING_TARGET_INACTIVE_MESSAGE,
          );
      }
    },
  );
  defineAction(
    "resolveSymptomNotification",
    "症状の確認の通知（SYMPTOM_ONGOING）を完了にし、その症状の記録を解消にする",
    async ({ user, env }, id) => {
      switch (await resolveSymptomNotification(user.id, id, env.DB)) {
        case "resolved":
          return;
        case "not-found":
          throw notFoundError("通知");
        case "symptom-not-found":
          throw new AppGraphqlError(
            "CONFLICT",
            NOTIFIED_SYMPTOM_NOT_FOUND_MESSAGE,
          );
      }
    },
  );

  builder.mutationField("snoozeNotification", (t) =>
    t.field({
      type: payload,
      description:
        "通知を、今から days 日後まで延期する。その日時になると、未対応・未読に戻り、もう一度送る。メモリーへ移したねこの通知などは延期されない",
      args: {
        id: t.arg.id({ required: true }),
        days: t.arg.int({
          required: true,
          description: `1 から ${MAX_SNOOZE_DAYS} まで`,
        }),
      },
      resolve: async (_root, { id, days }, ctx) => {
        const until = snoozeUntil(new Date(), days);
        if (!until) {
          throw invalidInputError({
            days: [
              `延期する日数は 1 から ${MAX_SNOOZE_DAYS} で指定してください`,
            ],
          });
        }
        if (!(await snoozeNotification(ctx.user.id, id, until, ctx.env.DB))) {
          throw notFoundError("通知");
        }
        return { item: await requireNotification(ctx, id) };
      },
    }),
  );

  const readPayloadRef = graphqlObjectRef<Notification[]>(
    "MarkNotificationsReadPayload",
  )(builder);
  builder.objectType(readPayloadRef, {
    fields: (t) => ({
      notifications: t.field({
        type: [notificationRef(builder)],
        description: "既読にした通知。参照できない通知は含めない",
        resolve: (read) => read,
      }),
    }),
  });
  builder.mutationField("markNotificationsRead", (t) =>
    t.field({
      type: readPayloadRef,
      description:
        "通知をまとめて既読にする。参照できない通知は、何もせずに無視する",
      args: { ids: t.arg.idList({ required: true }) },
      resolve: async (_root, { ids }, { user, env }) => {
        await markNotificationsRead(user.id, ids, env.DB);
        return listNotificationsForUser(user.id, ids, env.DB);
      },
    }),
  );
}
