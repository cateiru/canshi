import { renderNotificationEmail, renderTestEmail } from "@canshi/email";
import { logError } from "@/features/shared/logError";
import type { EmailHtmlContent } from "../domain/emailMessage";

/**
 * メールの HTML の本文を、`@canshi/email` のテンプレートで作る。作れなかったときは、お知らせを届けることを
 * 優先して null を返し、テキストの本文だけで送る（`./emailSender.ts`）。
 *
 * `react-dom/server` を使うため、Next.js の画面（Server Component）から import されるモジュール
 * （`./emailSender.ts` など）とは分け、送信のユースケース（Workflow から呼ぶ）からだけ使う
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
