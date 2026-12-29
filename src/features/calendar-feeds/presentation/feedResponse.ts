import { recordCalendarFeedAccess } from "@/application/calendar-feeds/mutations";
import {
  hashCalendarFeedToken,
  readCalendarFeedToken,
} from "@/domain/calendar-feeds/calendarFeed";
import {
  buildCalendarFeedEvents,
  CALENDAR_FEED_NAME,
  CALENDAR_FEED_REFRESH_MINUTES,
} from "@/domain/calendar-feeds/feedEvents";
import { serializeCalendar } from "@/domain/calendar-feeds/icalendar";
import { RATE_LIMITED_MESSAGE } from "@/domain/rate-limits/rateLimitPolicy";
import { rateLimitedHeaders } from "@/features/rate-limits/presentation/responses";
import type { Defer } from "@/features/shared/defer";
import { logError } from "@/features/shared/logError";
import {
  findCalendarFeedByTokenHash,
  listCalendarFeedSources,
} from "@/infrastructure/calendar-feeds/queries";
import {
  isRateLimited,
  type RateLimitEnv,
} from "@/infrastructure/rate-limits/rateLimiter";

type CalendarFeedEnv = Pick<Env, "DB"> & RateLimitEnv;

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
