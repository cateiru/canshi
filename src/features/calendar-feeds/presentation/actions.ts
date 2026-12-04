"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/features/auth/presentation/session";
import { RATE_LIMITED_MESSAGE } from "@/features/rate-limits/domain/rateLimitPolicy";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import {
  deleteCalendarFeed,
  issueCalendarFeed,
} from "../application/mutations";
import { CALENDAR_FEED_SETTINGS_PATH } from "./paths";

export type IssueCalendarFeedResult =
  /** 発行したトークン。DB にはハッシュしか残らないため、画面に渡せるのはこのときだけ */
  | { token: string; formError?: undefined }
  | { token?: undefined; formError: string };

/**
 * ログイン中のユーザーのカレンダーの購読 URL を発行する。すでに発行していれば作り直し、
 * 前の URL は使えなくなる
 */
export async function issueCalendarFeedAction(): Promise<IssueCalendarFeedResult> {
  const user = await requireUser();
  // 短い時間に大量に作り直されないよう、ユーザーごとに数える
  if (await isRateLimited("calendar-feed-issue", { userId: user.id })) {
    return { formError: `${RATE_LIMITED_MESSAGE}。` };
  }
  const { token } = await issueCalendarFeed(user.id);
  revalidatePath(CALENDAR_FEED_SETTINGS_PATH);
  return { token };
}

/** ログイン中のユーザーのカレンダーの購読 URL を停止（削除）する */
export async function deleteCalendarFeedAction(): Promise<void> {
  const user = await requireUser();
  await deleteCalendarFeed(user.id);
  revalidatePath(CALENDAR_FEED_SETTINGS_PATH);
}
