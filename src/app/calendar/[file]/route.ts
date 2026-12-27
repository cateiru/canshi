import { getCloudflareContext } from "@opennextjs/cloudflare";
import { after } from "next/server";
import { respondCalendarFeed } from "@/features/calendar-feeds/presentation/feedResponse";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ file: string }> };

/**
 * カレンダーの購読 URL（`/calendar/<トークン>.ics`）。カレンダーアプリが読み、ユーザーが参照できる
 * ねこの予定を iCalendar で返す。ログインのセッションではなく URL のトークンで認証する
 */
export async function GET(request: Request, { params }: RouteContext) {
  const { file } = await params;
  return respondCalendarFeed(
    request,
    file,
    getCloudflareContext().env,
    (task) => after(task),
  );
}
