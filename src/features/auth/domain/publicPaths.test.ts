import { describe, expect, it } from "vitest";
import { isPublicPath } from "./publicPaths";

describe("isPublicPath", () => {
  it.each([
    "/login",
    "/login?callbackUrl=%2Fcats",
    "/robots.txt",
    "/sitemap.xml",
    "/manifest.webmanifest",
    "/sw.js",
    "/offline",
    "/icons/icon-192.png",
    "/images/bcs/bcs-1-fill.png",
    "/opengraph-image.png",
    "/help",
    "/help/feeding-modes",
    "/help/records/poop-records",
    "/terms",
    "/terms/changes",
    "/terms/changes/2027-01-07",
    "/privacy",
    "/privacy/changes",
    "/privacy/changes/2026-12-28",
    "/settings/appearance",
    // Auth0 でのログイン画面の開発用ページ（本番では 404）
    "/dev/login-page",
    // API トークンで認証する
    "/api/v1",
    "/api/v1/cats/cat-1/timeline",
    // Cookie か Authorization ヘッダーのセッションを、処理の中で確かめる
    "/api/app/graphql",
    // スマホアプリのログイン。コードを処理の中で確かめる
    "/login/app",
    "/api/app/login/token",
    // スマホアプリの対応する最低の版
    "/api/app/compatibility",
    // カレンダーの購読 URL のトークンで認証する
    "/calendar/abc.ics",
    // メールの配信停止の URL のトークンで認証する
    "/unsubscribe/header.payload.signature",
    "/unsubscribe/header.payload.signature/one-click",
  ])("%s はログインなしで取得できる", (pathname) => {
    expect(isPublicPath(pathname)).toBe(true);
  });

  it.each([
    "/",
    "/cats",
    "/cats/abc/poop-records",
    "/settings",
    "/settings/account",
    "/settings/appearance-other",
    "/dev",
    "/dev/modals",
    "/dev/login-page-other",
    "/api/auth/session",
    "/api/v10",
    "/api/app",
    "/api/app/graphql-other",
    "/api/app/login-other",
    "/api",
    "/api/media",
    "/api/media/uploads",
    "/media/asset-1",
    "/helper",
    "/terms-other",
    "/privacy-other",
    "/calendars",
    "/unsubscribed",
  ])("%s はログインが必要", (pathname) => {
    expect(isPublicPath(pathname)).toBe(false);
  });
});
