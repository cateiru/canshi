import { RATE_LIMITED_MESSAGE } from "@/features/rate-limits/domain/rateLimitPolicy";
import {
  isRateLimited,
  type RateLimitEnv,
} from "@/features/rate-limits/infrastructure/rateLimiter";
import { rateLimitedHeaders } from "@/features/rate-limits/presentation/responses";
import { logError } from "@/features/shared/logError";
import { recordCalendarFeedAccess } from "../application/mutations";
import {
  hashCalendarFeedToken,
  readCalendarFeedToken,
} from "../domain/calendarFeed";
import {
  buildCalendarFeedEvents,
  CALENDAR_FEED_NAME,
  CALENDAR_FEED_REFRESH_MINUTES,
} from "../domain/feedEvents";
import { serializeCalendar } from "../domain/icalendar";
import {
  findCalendarFeedByTokenHash,
  listCalendarFeedSources,
} from "../infrastructure/queries";

type CalendarFeedEnv = Pick<Env, "DB"> & RateLimitEnv;

/** 予定を外の環境（カレンダーアプリ）へ返すときの、待たずに済ませたい処理を渡す関数（`after`） */
type Defer = (task: () => Promise<void>) => void;

function notFound(): Response {
  return new Response("Not Found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

/**
 * カレンダーの購読 URL（`/calendar/<トークン>.ics`）への GET に、ユーザーの予定を iCalendar で返す。
 * カレンダーアプリはログインできないため、URL のトークンで認証する。トークンの形が違う・見つからない
 * （作り直した・停止した）ときは、どちらか分からないよう同じ 404 にする
 */
export async function respondCalendarFeed(
  request: Request,
  fileName: string,
  env: CalendarFeedEnv,
  defer: Defer,
): Promise<Response> {
  const token = readCalendarFeedToken(fileName);
  if (token == null) {
    return notFound();
  }
  const tokenHash = await hashCalendarFeedToken(token);
  const feed = await findCalendarFeedByTokenHash(tokenHash, env.DB);
  if (feed == null) {
    return notFound();
  }
  if (await isRateLimited("calendar-feed", { userId: feed.userId }, { env })) {
    return new Response(RATE_LIMITED_MESSAGE, {
      status: 429,
      headers: {
        ...rateLimitedHeaders(),
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }

  const now = new Date();
  const sources = await listCalendarFeedSources(feed.userId, env.DB);
  const body = serializeCalendar({
    name: CALENDAR_FEED_NAME,
    refreshIntervalMinutes: CALENDAR_FEED_REFRESH_MINUTES,
    events: buildCalendarFeedEvents(sources, new URL(request.url).origin, now),
    now,
  });
  // 読んだ日時の記録は、予定を返すのを待たせない
  defer(() =>
    recordCalendarFeedAccess(tokenHash, now, env.DB).catch((error) => {
      logError(
        "カレンダーの購読 URL を読んだ日時を記録できませんでした",
        error,
      );
    }),
  );

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="canshi.ics"',
      // URL ごとにユーザーの予定を返すため、共有のキャッシュには載せない
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // URL にトークンを含むため、検索エンジンに載せない
      "X-Robots-Tag": "noindex",
    },
  });
}
