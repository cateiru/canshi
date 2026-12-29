import type { EmailMessageContent } from "@/domain/email-notifications/emailMessage";
import { logError } from "@/features/shared/logError";
import { getUnsubscribeSecret } from "./unsubscribeToken";

/** お知らせのメールの差出人の名前 */
const SENDER_NAME = "CANSHI";

export type EmailEnv = {
  EMAIL?: SendEmail;
  APP_ORIGIN?: string;
  NOTIFICATION_EMAIL_FROM?: string;
  EMAIL_UNSUBSCRIBE_SECRET?: string;
};

/** メールの送信に使う設定 */
export type EmailConfig = {
  binding: SendEmail;
  /** 差出人のアドレス。`wrangler.toml` の `allowed_sender_addresses` に含めたもの */
  from: string;
  /** メールに載せるリンクのオリジン */
  origin: string;
  /** 配信停止の URL のトークンに署名する鍵 */
  unsubscribeSecret: string;
};

/**
 * メールの送信の設定を読む。Workflow のステップはリクエストの外なので、`this.env` を渡す。
 * バインディング・オリジン・差出人のどれかがない環境（プレビューなど）では null を返す（送信をスキップする）。
 * 配信停止の鍵だけがないのは設定の漏れなので、止める方法のないメールは送らず、エラーを残す
 */
export function getEmailConfig(env: EmailEnv): EmailConfig | null {
  const {
    EMAIL: binding,
    APP_ORIGIN: origin,
    NOTIFICATION_EMAIL_FROM: from,
  } = env;
  if (!binding || !origin || !from) {
    return null;
  }
  const unsubscribeSecret = getUnsubscribeSecret(env);
  if (!unsubscribeSecret) {
    logError(
      "EMAIL_UNSUBSCRIBE_SECRET がないか短すぎるため、お知らせのメールを送れません",
    );
    return null;
  }
  return { binding, origin, from, unsubscribeSecret };
}

/**
 * メールの送信の結果。`code` は Email Service のエラーコード
 * （https://developers.cloudflare.com/email-service/api/send-emails/workers-api/#error-codes）。
 * - `sent`：Email Service が受け付けた（届いたとは限らない）
 * - `suppressed`：このアドレスは、届かなかった・迷惑メールとして報告されたなどの理由で送信が止められている
 * - `blocked`：送信の上限など、どの宛先にも送れない状態
 * - `rejected`：上のほかの理由で受け付けられなかった
 */
export type EmailSendResult =
  | { outcome: "sent" }
  | { outcome: "suppressed" | "blocked" | "rejected"; code: string };

/**
 * 送るメール。`html` は `./emailHtml.ts` の `renderEmailHtml` で作った HTML で、作れなかったときは null にして
 * テキストの本文だけで送る
 */
export type OutgoingEmail = Omit<EmailMessageContent, "html"> & {
  html: string | null;
};

/** どの宛先にも送れない状態を表すエラーコード。続けて送っても失敗するため、その回の残りは送らない */
const BLOCKED_ERROR_CODES: ReadonlySet<string> = new Set([
  "E_RATE_LIMIT_EXCEEDED",
  "E_DAILY_LIMIT_EXCEEDED",
  "E_ACCOUNT_SUSPENDED",
  "E_SENDER_NOT_VERIFIED",
  "E_SENDER_DOMAIN_NOT_AVAILABLE",
  "E_SENDER_DOMAIN_NOT_CONFIGURED",
  "E_EMAIL_SENDING_NOT_READY",
]);

function errorCodeOf(error: unknown): string | null {
  return error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    error.code.startsWith("E_")
    ? error.code
    : null;
}

/**
 * メールを 1 通送る。Email Service がエラーコードを付けて断ったときは結果として返す。コードのない
 * 例外（通信の途中で切れたなど）は、受け付けられたか分からないため、そのまま投げる
 */
export async function sendEmail(
  { binding, from }: EmailConfig,
  to: string,
  { subject, text, html, oneClickUnsubscribeUrl }: OutgoingEmail,
): Promise<EmailSendResult> {
  try {
    await binding.send({
      to,
      from: { name: SENDER_NAME, email: from },
      subject,
      text,
      ...(html === null ? {} : { html }),
      headers: {
        "Auto-Submitted": "auto-generated",
        // メールアプリの「配信停止」だけで止められるようにする（RFC 8058 の One-Click）
        "List-Unsubscribe": `<${oneClickUnsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    return { outcome: "sent" };
  } catch (error) {
    const code = errorCodeOf(error);
    if (!code) {
      throw error;
    }
    if (code === "E_RECIPIENT_SUPPRESSED") {
      return { outcome: "suppressed", code };
    }
    return {
      outcome: BLOCKED_ERROR_CODES.has(code) ? "blocked" : "rejected",
      code,
    };
  }
}
