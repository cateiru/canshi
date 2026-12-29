import { getCookie } from "hono/cookie";
import {
  COOKIE_RENEWAL_PATH,
  reissuedAppearanceCookies,
} from "@/domain/appearance/cookies";
import { migratedTourCookies } from "@/domain/tour/tourCookie";
import type { ServerApp } from "@/server/types";

export function defineAppearanceRoutes(app: ServerApp) {
  // 見た目の設定とガイドの Cookie を付け直す。この端末の Cookie だけを見るため、ログインは確かめない
  app.post(COOKIE_RENEWAL_PATH, (c) => {
    const read = (name: string) => getCookie(c, name);
    for (const cookie of [
      ...reissuedAppearanceCookies(read),
      ...migratedTourCookies(read),
    ]) {
      c.header("Set-Cookie", cookie, { append: true });
    }
    return c.body(null, 204);
  });
}
