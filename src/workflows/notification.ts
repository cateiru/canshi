import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers";
import type { VapidKeys } from "@block65/webcrypto-web-push";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { notifications } from "@/db/schema";
import {
  listEmailRecipients,
  type SendEmailOutcome,
  sendNotificationEmail,
  sendTestEmail,
} from "@/features/email-notifications/application/sendEmails";
import { getEmailConfig } from "@/features/email-notifications/infrastructure/emailSender";
import { generateNotifications } from "@/features/notifications/application/generate";
import {
  buildPushAccessIndex,
  selectPushTargets,
} from "@/features/push/domain/targets";
import {
  listCatAccessesOfSubscribers,
  listHouseholdAccessesOfSubscribers,
  listPushDeliveries,
  listPushSubscriptions,
  listUnpushedNotifications,
} from "@/features/push/infrastructure/queries";
import { sendPushToSubscription } from "@/features/push/infrastructure/sendPush";
import {
  listPushTestTargets,
  type PushTestTarget,
  sendTestPush,
} from "@/features/push/infrastructure/sendTestPush";
import { getVapidKeys } from "@/features/push/infrastructure/vapid";
import { logError } from "@/features/shared/logError";

function deliveryKey(notificationId: string, subscriptionId: string): string {
  return `${notificationId}:${subscriptionId}`;
}

type NotificationWorkflowParams = Record<string, never>;

/**
 * `29` のスケジュール実行本体。`worker.ts` の `scheduled` ハンドラから 15 分ごとに
 * インスタンスが作られる（`wrangler.toml` の `[triggers]`）。
 *
 * Workflow のステップはリクエストの外で実行されるため `getCloudflareContext()`
 * （`src/db/client.ts` の `getDb()` が内部で使う）が使えない。そのため、この
 * Workflow だけは自身の `this.env.DB` を明示的に渡す
 */
export class NotificationWorkflow extends WorkflowEntrypoint<
  Env,
  NotificationWorkflowParams
> {
  async run(
    event: WorkflowEvent<NotificationWorkflowParams>,
    step: WorkflowStep,
  ): Promise<void> {
    try {
      await this.generateAndSend(step, event.timestamp);
    } catch (error) {
      // ステップの失敗で Workflow が終わっても、Worker の実行は成功として扱われ、Tail Worker に例外が届かない。
      // 失敗したことが Mackerel に残るよう、ここでログに出してから投げ直す
      logError("通知の定期実行に失敗しました", error);
      throw error;
    }
  }

  /** 通知を作り、まだ送っていない通知とテスト通知を、Push とメールで送る */
  private async generateAndSend(step: WorkflowStep, now: Date): Promise<void> {
    await step.do("generate notifications", async () => {
      await generateNotifications(now, this.env.DB);
    });

    // 片方の失敗やリトライの待ち時間で、もう片方が止まったり遅れたりしないよう、並行して送る
    const results = await Promise.allSettled([
      this.sendPushes(step, now),
      this.sendEmails(step, now),
    ]);
    const errors = results.flatMap((result) =>
      result.status === "rejected" ? [result.reason] : [],
    );
    if (errors.length > 1) {
      throw new AggregateError(errors, "Push とメールの送信に失敗しました");
    }
    if (errors.length === 1) {
      throw errors[0];
    }
  }

  /** まだ送っていない通知とテスト通知を、Push で送る */
  private async sendPushes(step: WorkflowStep, now: Date): Promise<void> {
    const vapid = getVapidKeys(this.env);
    if (!vapid) {
      // VAPID 鍵が未設定の環境（鍵未生成のローカル環境など）では、通知の生成だけ行い
      // Push 送信はスキップする
      return;
    }

    await this.sendNotificationPushes(step, vapid, now);

    // 通知設定で予約されたテスト通知。テスト通知の送信の失敗が通常の通知を遅らせないよう、
    // 通常の通知を送り終えてから送る
    await this.sendTestPushes(step, vapid);
  }

  /** 生成済みでまだ送っていない通知を、送り先の購読へ送る */
  private async sendNotificationPushes(
    step: WorkflowStep,
    vapid: VapidKeys,
    now: Date,
  ): Promise<void> {
    const { pending, subscriptions, catAccesses, householdAccesses } =
      await step.do("list pending pushes", async () => {
        const [pending, subscriptions, catAccesses, householdAccesses] =
          await Promise.all([
            listUnpushedNotifications(now, this.env.DB),
            listPushSubscriptions(this.env.DB),
            listCatAccessesOfSubscribers(this.env.DB),
            listHouseholdAccessesOfSubscribers(this.env.DB),
          ]);
        return { pending, subscriptions, catAccesses, householdAccesses };
      });
    // 通知は、その猫の家（家についての通知はその家）のメンバーの購読にだけ送る。ユーザーについての
    // 通知は、そのユーザー本人の購読にだけ送る。
    // 別の家の通知（タイトル・本文に猫の名前を含む）を、関係のない端末に送らない
    const accessIndex = buildPushAccessIndex(catAccesses, householdAccesses);
    const targetsOf = (notification: {
      catId: string | null;
      householdId: string | null;
      userId: string | null;
    }) => selectPushTargets(notification, subscriptions, accessIndex);

    if (pending.length === 0 || subscriptions.length === 0) {
      return;
    }

    // 前回の実行で一部の購読にだけ送信できている場合、その組み合わせへは再送しない
    const existingDeliveries = await step.do(
      "list existing deliveries",
      async () =>
        listPushDeliveries(
          pending.map((notification) => notification.id),
          this.env.DB,
        ),
    );
    const delivered = new Set(
      existingDeliveries.map((d) =>
        deliveryKey(d.notificationId, d.subscriptionId),
      ),
    );
    // 404／410、または失敗上限到達で削除された購読。以後はどの通知に対しても再試行しない
    const removedSubscriptionIds = new Set<string>();

    for (const notification of pending) {
      for (const subscription of targetsOf(notification)) {
        if (removedSubscriptionIds.has(subscription.id)) {
          continue;
        }
        const key = deliveryKey(notification.id, subscription.id);
        if (delivered.has(key)) {
          continue;
        }

        try {
          const result = await step.do(
            `push ${notification.id} -> ${subscription.id}`,
            {
              retries: {
                limit: 3,
                delay: "30 seconds",
                backoff: "exponential",
              },
            },
            async () => {
              const sendResult = await sendPushToSubscription(
                getDb(this.env.DB),
                subscription,
                notification,
                vapid,
              );
              if (sendResult.outcome === "retriable") {
                // 429／5xx はここで例外にして、このステップのリトライ（上の retries）に
                // 委ねる。揉み消して正常終了すると、リトライが一度も使われないまま
                // 「処理済み」になってしまう
                throw new Error(
                  `Push応答が一時的な失敗でした（status=${sendResult.status}）`,
                );
              }
              return sendResult;
            },
          );
          if (result.outcome === "sent") {
            delivered.add(key);
          } else if (result.outcome === "removed") {
            removedSubscriptionIds.add(subscription.id);
          }
          // "failed"（429／5xx 以外の確定失敗）はここでは未解決のまま残し、
          // 次回のスケジュール実行でこの組み合わせだけ再試行する
        } catch (error) {
          // リトライ上限まで 429／5xx が続いた場合もここに来る。他の購読・通知の処理は続け、
          // この組み合わせは未解決のまま残して次回のスケジュール実行に委ねる
          logError("Push通知の送信に失敗しました", error, {
            notificationId: notification.id,
            subscriptionId: subscription.id,
          });
        }
      }
    }

    await step.do("mark notifications as pushed", async () => {
      const db = getDb(this.env.DB);
      const pushedAt = new Date();
      for (const notification of pending) {
        // この実行時点で存在した送り先の購読すべてが、送信済みか削除済みになっている場合だけ
        // 送信済みとして確定する。未解決の組み合わせが残る通知は pushedAt を更新せず、
        // 次回のスケジュール実行でその購読だけを対象に再試行する。送り先がない通知
        // （家のメンバーが誰も購読していない）は、そのまま送信済みにする
        const allResolved = targetsOf(notification).every(
          (subscription) =>
            removedSubscriptionIds.has(subscription.id) ||
            delivered.has(deliveryKey(notification.id, subscription.id)),
        );
        if (!allResolved) {
          continue;
        }
        await db
          .update(notifications)
          .set({ pushedAt })
          .where(eq(notifications.id, notification.id));
      }
    });
  }

  /**
   * 予約されたテスト通知を送る（`src/features/push/infrastructure/sendTestPush.ts`）。テスト通知はステップの
   * リトライで待たず、送れなかった予約は残して次のスケジュール実行で送り直す。リトライで待つと、
   * 実行が次のスケジュール実行と重なって同じ予約を二重に送ることがあるため
   */
  private async sendTestPushes(
    step: WorkflowStep,
    vapid: VapidKeys,
  ): Promise<void> {
    let targets: PushTestTarget[];
    try {
      targets = await step.do(
        "list push test requests",
        { retries: { limit: 0, delay: "10 seconds" } },
        async () => listPushTestTargets(this.env.DB),
      );
    } catch (error) {
      logError("テスト通知の予約の取得に失敗しました", error);
      return;
    }

    for (const target of targets) {
      try {
        await step.do(
          `push test ${target.requestId}`,
          { retries: { limit: 0, delay: "10 seconds" } },
          async () => {
            const result = await sendTestPush(
              getDb(this.env.DB),
              target,
              vapid,
            );
            if (result.outcome === "retriable") {
              // 429／5xx では予約が残っているので、次のスケジュール実行で送り直す
              logError("テスト通知の送信が一時的な失敗でした", undefined, {
                requestId: target.requestId,
                status: result.status,
              });
            }
            return result;
          },
        );
      } catch (error) {
        logError("テスト通知の送信に失敗しました", error, {
          requestId: target.requestId,
          subscriptionId: target.subscription.id,
        });
      }
    }
  }

  /**
   * まだ送っていない通知とテストメールを、メールでも受け取るユーザーに送る。1 回の実行につき、
   * 通知はユーザーごとに 1 通にまとめる（`src/features/email-notifications/application/sendEmails.ts`）
   */
  private async sendEmails(step: WorkflowStep, now: Date): Promise<void> {
    const config = getEmailConfig(this.env);
    if (!config) {
      return;
    }

    // ステップの結果は Workflow の記録に残るため、メールアドレスや通知の内容は返さず、ユーザーの ID だけを返す
    const { userIds, testUserIds } = await step.do(
      "list email recipients",
      async () => listEmailRecipients(now, this.env.DB),
    );
    const canContinue = await this.sendEmailToEach(
      step,
      "email",
      userIds,
      (userId) => sendNotificationEmail(userId, now, config, this.env.DB),
    );
    if (canContinue) {
      await this.sendEmailToEach(step, "email test", testUserIds, (userId) =>
        sendTestEmail(userId, now, config, this.env.DB),
      );
    }
  }

  /**
   * ユーザーごとに 1 つのステップでメールを送る。ステップのリトライでは待たず、送れなかったものは次の
   * スケジュール実行で送り直す。送信の上限に達したときなど、どの宛先にも送れないときは、残りの
   * ユーザーに送らずに false を返す
   */
  private async sendEmailToEach(
    step: WorkflowStep,
    stepName: string,
    userIds: string[],
    send: (userId: string) => Promise<SendEmailOutcome>,
  ): Promise<boolean> {
    for (const userId of userIds) {
      try {
        const outcome = await step.do(
          `${stepName} ${userId}`,
          { retries: { limit: 0, delay: "10 seconds" } },
          async () => send(userId),
        );
        if (outcome === "blocked") {
          return false;
        }
      } catch (error) {
        // ほかのユーザーへの送信は続ける
        logError("お知らせのメールの送信の処理に失敗しました", error, {
          userId,
        });
      }
    }
    return true;
  }
}
