import { MAX_EMAILS_PER_DAY } from "@/domain/email-notifications/defaults";
import type { EmailClaim } from "@/domain/email-notifications/emailDeliveryRepository";
import {
  buildNotificationEmail,
  buildTestEmail,
  type EmailLinkParams,
  type EmailMessageContent,
  type EmailNotification,
} from "@/domain/email-notifications/emailMessage";
import { logError, logWarning } from "@/features/shared/logError";
import { createEmailDeliveryRepository } from "@/infrastructure/email-notifications/emailDeliveryRepository";
import { renderEmailHtml } from "@/infrastructure/email-notifications/emailHtml";
import {
  type EmailConfig,
  sendEmail,
} from "@/infrastructure/email-notifications/emailSender";
import {
  findTestRequest,
  findUnsentEmail,
  listRecipientIds,
  listTestRecipientIds,
} from "@/infrastructure/email-notifications/queries";
import { signUnsubscribeToken } from "@/infrastructure/email-notifications/unsubscribeToken";

/*
 * お知らせのメールの送信（ユースケース）。15 分ごとのスケジュール実行（`src/workflows/notification.ts`）から呼ぶ。
 * 1 回の実行につきユーザーごとに 1 通にまとめ、同じ時刻に出たお知らせが何通も届かないようにする
 */

/** この回にメールを送るユーザー。Workflow の記録に残るため、ID だけを持つ */
export type EmailRecipients = {
  /** お知らせを送るユーザー */
  userIds: string[];
  /** テストメールを送るユーザー */
  testUserIds: string[];
};

/** 1 人分の送信の結果。`blocked` は、どの宛先にも送れない状態のため、残りのユーザーにも送らない */
export type SendEmailOutcome = "sent" | "skipped" | "failed" | "blocked";

/** この回にメールを送るユーザーを選ぶ。1 日に送る上限（`MAX_EMAILS_PER_DAY`）の数より多くは選ばない */
export async function listEmailRecipients(
  now: Date,
  d1: D1Database,
): Promise<EmailRecipients> {
  await createEmailDeliveryRepository(d1).deleteExpiredSends(now);
  return {
    userIds: await listRecipientIds(now, MAX_EMAILS_PER_DAY, d1),
    testUserIds: await listTestRecipientIds(now, MAX_EMAILS_PER_DAY, d1),
  };
}

/**
 * ユーザーに、まだ送っていないお知らせを 1 通にまとめて送る。スケジュール実行が重なっても二重に送らないよう、
 * 送る前にお知らせを確保し、Email Service が受け付けなかったときだけ確保を解いて次の実行で送り直す。
 * 受け付けられたか分からないときは、二重に送るより送らないほうを選び、確保したままにする
 */
export async function sendNotificationEmail(
  userId: string,
  now: Date,
  config: EmailConfig,
  d1: D1Database,
): Promise<SendEmailOutcome> {
  const unsent = await findUnsentEmail(userId, now, d1);
  if (!unsent) {
    return "skipped";
  }
  const links = await createLinkParams(userId, config);
  const repository = createEmailDeliveryRepository(d1);
  const claim = await repository.claim(
    userId,
    unsent.notifications.map(({ id }) => id),
    now,
  );
  if (claim.status !== "claimed") {
    return unclaimedOutcome(claim.status);
  }
  const { sendId, notificationIds } = claim;
  const claimed = unsent.notifications.filter(({ id }) =>
    notificationIds.includes(id),
  );
  if (!isNonEmpty(claimed)) {
    return "skipped";
  }
  return deliver(
    {
      userId,
      address: unsent.address,
      message: buildNotificationEmail(claimed, links),
      cancel: () => repository.cancelSend(sendId),
      release: () => repository.release(sendId, userId, notificationIds),
    },
    config,
  );
}

/** 予約されたテストメールを送る。二重に送らない・送り直す条件は、お知らせのメールと同じ */
export async function sendTestEmail(
  userId: string,
  now: Date,
  config: EmailConfig,
  d1: D1Database,
): Promise<SendEmailOutcome> {
  const request = await findTestRequest(userId, now, d1);
  if (!request) {
    return "skipped";
  }
  const links = await createLinkParams(userId, config);
  const repository = createEmailDeliveryRepository(d1);
  const { address, requestedAt } = request;
  const claim = await repository.claimTestRequest(userId, requestedAt, now);
  if (claim.status !== "claimed") {
    return unclaimedOutcome(claim.status);
  }
  const { sendId } = claim;
  return deliver(
    {
      userId,
      address,
      message: buildTestEmail(links),
      cancel: () => repository.cancelSend(sendId),
      release: () => repository.restoreTestRequest(sendId, userId, requestedAt),
    },
    config,
  );
}

/** メールに載せる URL を作る値。作れなかったときに送信の枠を使わないよう、確保する前に呼ぶ */
async function createLinkParams(
  userId: string,
  { origin, unsubscribeSecret }: EmailConfig,
): Promise<EmailLinkParams> {
  return {
    origin,
    unsubscribeToken: await signUnsubscribeToken(userId, unsubscribeSecret),
  };
}

function isNonEmpty<T extends EmailNotification>(
  items: T[],
): items is [T, ...T[]] {
  return items.length > 0;
}

/** 確保できなかったときの結果。1 日に送る上限に達していたら、残りのユーザーにも送らない */
function unclaimedOutcome(
  status: Exclude<EmailClaim["status"], "claimed">,
): SendEmailOutcome {
  if (status === "unavailable") {
    return "skipped";
  }
  logWarning("お知らせのメールが 1 日の上限に達しています");
  return "blocked";
}

/**
 * 確保したメールを送る。`release` は、送り直せるように確保を解く処理、`cancel` は、確保したまま送信の枠だけを
 * 返す処理。エラーのメッセージには宛先のアドレスが入りうるため、エラーコードだけをログに残す
 */
async function deliver(
  {
    userId,
    address,
    message,
    cancel,
    release,
  }: {
    userId: string;
    address: string;
    message: EmailMessageContent;
    cancel: () => Promise<void>;
    release: () => Promise<void>;
  },
  config: EmailConfig,
): Promise<SendEmailOutcome> {
  const result = await sendEmail(config, address, {
    ...message,
    html: renderEmailHtml(message.html),
  });
  if (result.outcome === "sent") {
    return "sent";
  }
  if (result.outcome === "suppressed") {
    // 送り直しても届かないため、確保したままにして次の実行で送らない
    logWarning("送信が止められている宛先のため、メールを送りませんでした", {
      userId,
      code: result.code,
    });
    await cancel();
    return "failed";
  }
  logError("お知らせのメールの送信に失敗しました", undefined, {
    userId,
    code: result.code,
  });
  await release();
  return result.outcome === "blocked" ? "blocked" : "failed";
}
