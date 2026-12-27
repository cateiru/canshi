"use server";

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { logError } from "@/features/shared/logError";
import { unsubscribeByToken } from "./unsubscribe";

export type EmailNotificationActionResult = { error?: string };

/**
 * メールの配信停止のページ（`src/app/unsubscribe/[token]/page.tsx`）で、メールを止める。ログインしていなくても
 * 使えるよう、URL のトークンで誰のメールかを確かめる。権限が変わっていても止められるよう、権限は確かめない
 */
export async function unsubscribeFromEmailAction(
  token: string,
): Promise<EmailNotificationActionResult> {
  try {
    // Server Action の引数は、型どおりとは限らない
    if (
      typeof token !== "string" ||
      !(await unsubscribeByToken(token, getCloudflareContext().env))
    ) {
      return { error: "このリンクではメールを止められません" };
    }
    return {};
  } catch (error) {
    logError("お知らせのメールの配信停止に失敗しました", error);
    return {
      error:
        "メールを止められませんでした。時間をおいて、もう一度お試しください",
    };
  }
}
