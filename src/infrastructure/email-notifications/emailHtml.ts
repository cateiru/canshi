import { renderNotificationEmail, renderTestEmail } from "@canshi/email";
import type { EmailHtmlContent } from "@/domain/email-notifications/emailMessage";
import { logError } from "@/features/shared/logError";

/**
 * メールの HTML の本文を、`@canshi/email` のテンプレートで作る。作れなかったときは、お知らせを届けることを
 * 優先して null を返し、テキストの本文だけで送る（`./emailSender.ts`）。
 *
 * `react-dom/server` を使って重いため、ほかのモジュール（`./emailSender.ts` など）とは分け、送信のユースケース
 * （Workflow から呼ぶ）からだけ使う
 */
export function renderEmailHtml(content: EmailHtmlContent): string | null {
  try {
    switch (content.template) {
      case "notification":
        return renderNotificationEmail(content);
      case "test":
        return renderTestEmail(content);
    }
  } catch (error) {
    logError(
      "お知らせのメールの HTML を作れなかったため、テキストだけで送ります",
      error,
      { template: content.template },
    );
    return null;
  }
}
