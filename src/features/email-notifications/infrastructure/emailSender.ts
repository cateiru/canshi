import type { EmailMessageContent } from "../domain/emailMessage";

/** お知らせのメールの差出人の名前 */
const SENDER_NAME = "CANSHI";

type EmailEnv = {
  EMAIL?: SendEmail;
  APP_ORIGIN?: string;
  NOTIFICATION_EMAIL_FROM?: string;
};

/** メールの送信に使う設定 */
export type EmailConfig = {
  binding: SendEmail;
  /** 差出人のアドレス。`wrangler.toml` の `allowed_sender_addresses` に含めたもの */
  from: string;
  /** メールに載せるリンクのオリジン */
  origin: string;
};

/**
 * メールの送信の設定を読む。Workflow のステップはリクエストの外なので、`this.env` を渡す。
 * どれかがない環境（プレビューなど）では null を返す（送信をスキップする）
 */
export function getEmailConfig(env: EmailEnv): EmailConfig | null {
  const {
    EMAIL: binding,
    APP_ORIGIN: origin,
    NOTIFICATION_EMAIL_FROM: from,
  } = env;
  return binding && origin && from ? { binding, origin, from } : null;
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
  { subject, text, unsubscribeUrl }: EmailMessageContent,
): Promise<EmailSendResult> {
  try {
    await binding.send({
      to,
      from: { name: SENDER_NAME, email: from },
      subject,
      text,
      headers: {
        "Auto-Submitted": "auto-generated",
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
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
