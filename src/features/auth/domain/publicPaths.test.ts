import { describe, expect, it } from "vitest";
import { isPublicPath } from "./publicPaths";

describe("isPublicPath", () => {
  it.each([
    "/login",
    "/offline",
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
    // メールの配信停止の URL のトークンで認証する
    "/unsubscribe/header.payload.signature",
  ])("%s はログインなしで見られる", (pathname) => {
    expect(isPublicPath(pathname)).toBe(true);
  });

  it.each([
    "/",
    "/logins",
    "/cats",
    "/cats/abc/poop-records",
    "/settings",
    "/settings/account",
    "/settings/appearance-other",
    "/dev",
    "/dev/modals",
    "/dev/login-page-other",
    "/helper",
    "/terms-other",
    "/privacy-other",
    "/unsubscribed",
  ])("%s はログインが必要", (pathname) => {
    expect(isPublicPath(pathname)).toBe(false);
  });
});
