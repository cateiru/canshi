import { logError, logWarning } from "@/features/shared/logError";
import { MAX_EMAILS_PER_DAY } from "../domain/defaults";
import type { EmailDeliveryRepository } from "../domain/emailDeliveryRepository";
import {
  buildNotificationEmail,
  buildTestEmail,
  type EmailMessageContent,
  type EmailNotification,
} from "../domain/emailMessage";
import { createEmailDeliveryRepository } from "../infrastructure/emailDeliveryRepository";
import { type EmailConfig, sendEmail } from "../infrastructure/emailSender";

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
  d1?: D1Database,
): Promise<EmailRecipients> {
  const repository = createEmailDeliveryRepository(d1);
  await repository.deleteExpiredSends(now);
  return {
    userIds: await repository.listRecipientIds(now, MAX_EMAILS_PER_DAY),
    testUserIds: await repository.listTestRecipientIds(now, MAX_EMAILS_PER_DAY),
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
  d1?: D1Database,
): Promise<SendEmailOutcome> {
  const repository = createEmailDeliveryRepository(d1);
  const unsent = await repository.findUnsentEmail(userId, now);
  if (!unsent) {
    return "skipped";
  }
  const claimedIds = new Set(
    await repository.claim(
      userId,
      unsent.notifications.map(({ id }) => id),
      now,
    ),
  );
  const claimed = unsent.notifications.filter(({ id }) => claimedIds.has(id));
  if (!isNonEmpty(claimed)) {
    return "skipped";
  }
  return deliver(
    {
      userId,
      address: unsent.address,
      message: buildNotificationEmail(claimed, config.origin),
      now,
      release: () => repository.release(userId, [...claimedIds]),
    },
    config,
    repository,
  );
}

/** 予約されたテストメールを送る。二重に送らない・送り直す条件は、お知らせのメールと同じ */
export async function sendTestEmail(
  userId: string,
  now: Date,
  config: EmailConfig,
  d1?: D1Database,
): Promise<SendEmailOutcome> {
  const repository = createEmailDeliveryRepository(d1);
  const request = await repository.findTestRequest(userId, now);
  if (
    !request ||
    !(await repository.claimTestRequest(userId, request.requestedAt))
  ) {
    return "skipped";
  }
  return deliver(
    {
      userId,
      address: request.address,
      message: buildTestEmail(config.origin),
      now,
      release: () => repository.restoreTestRequest(userId, request.requestedAt),
    },
    config,
    repository,
  );
}

function isNonEmpty<T extends EmailNotification>(
  items: T[],
): items is [T, ...T[]] {
  return items.length > 0;
}

/**
 * 確保したメールを、1 日に送る上限の枠を取って送る。`release` は、送り直せるように確保を解く処理。
 * エラーのメッセージには宛先のアドレスが入りうるため、エラーコードだけをログに残す
 */
async function deliver(
  {
    userId,
    address,
    message,
    now,
    release,
  }: {
    userId: string;
    address: string;
    message: EmailMessageContent;
    now: Date;
    release: () => Promise<void>;
  },
  config: EmailConfig,
  repository: EmailDeliveryRepository,
): Promise<SendEmailOutcome> {
  const sendId = await repository.reserveSend(now);
  if (!sendId) {
    logWarning("お知らせのメールが 1 日の上限に達しています");
    await release();
    return "blocked";
  }
  const result = await sendEmail(config, address, message);
  if (result.outcome === "sent") {
    return "sent";
  }
  await repository.cancelSend(sendId);
  if (result.outcome === "suppressed") {
    // 送り直しても届かないため、確保したままにして次の実行で送らない
    logWarning("送信が止められている宛先のため、メールを送りませんでした", {
      userId,
      code: result.code,
    });
    return "failed";
  }
  logError("お知らせのメールの送信に失敗しました", undefined, {
    userId,
    code: result.code,
  });
  await release();
  return result.outcome === "blocked" ? "blocked" : "failed";
}
