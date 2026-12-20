import type { SendAnnouncementRequest } from "../api/types";
import {
  ANNOUNCEMENT_BODY_MAX_LENGTH,
  ANNOUNCEMENT_TITLE_MAX_LENGTH,
} from "../models";
import { isUuid } from "../uuid";

/**
 * お知らせを送る入力（`POST /api/announcements` の JSON）を読む。
 * 画面（送るフォーム）とサーバーの両方で使うため、D1・Drizzle・Workers の型に依存させない
 */

/** 通知の本文に入れる、お知らせの本文の先頭の文字数 */
const NOTIFICATION_BODY_LENGTH = 100;

export type AnnouncementErrors = { title?: string; body?: string };

function textError(
  label: string,
  value: string,
  maxLength: number,
): string | undefined {
  const { length } = value.trim();
  if (length === 0) {
    return `${label}を入力してください`;
  }
  return length > maxLength
    ? `${label}は${maxLength}文字以内で入力してください`
    : undefined;
}

/** タイトル・本文の誤り。どちらも正しければ null */
export function announcementErrors(input: {
  title: string;
  body: string;
}): AnnouncementErrors | null {
  const title = textError(
    "タイトル",
    input.title,
    ANNOUNCEMENT_TITLE_MAX_LENGTH,
  );
  const body = textError("本文", input.body, ANNOUNCEMENT_BODY_MAX_LENGTH);
  return title || body ? { title, body } : null;
}

export type ParsedAnnouncement =
  | { ok: true; values: SendAnnouncementRequest }
  | { ok: false; error: string };

export function parseAnnouncement(value: unknown): ParsedAnnouncement {
  const { id, title, body, sendsPush, sendsEmail } =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};
  if (!isUuid(id)) {
    return { ok: false, error: "お知らせの ID が正しくありません" };
  }
  if (typeof sendsPush !== "boolean" || typeof sendsEmail !== "boolean") {
    return { ok: false, error: "送る方法が正しくありません" };
  }
  const input = {
    title: typeof title === "string" ? title.trim() : "",
    body: typeof body === "string" ? body.trim() : "",
  };
  const errors = announcementErrors(input);
  const error = errors?.title ?? errors?.body;
  return error
    ? { ok: false, error }
    : {
        ok: true,
        values: { id: id.toLowerCase(), ...input, sendsPush, sendsEmail },
      };
}

/**
 * 通知（通知センター・プッシュ通知・メール）に載せる本文。お知らせの本文の先頭を、改行を詰めて 1 行にし、
 * 長ければ末尾を「…」にする
 */
export function announcementNotificationBody(body: string): string {
  const characters = Array.from(body.trim().replace(/\s+/g, " "));
  return characters.length > NOTIFICATION_BODY_LENGTH
    ? `${characters.slice(0, NOTIFICATION_BODY_LENGTH).join("")}…`
    : characters.join("");
}
