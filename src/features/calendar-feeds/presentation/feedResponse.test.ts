// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_D1 } from "@/db/testing/testDb";
import { hashCalendarFeedToken } from "@/domain/calendar-feeds/calendarFeed";
import { respondCalendarFeed } from "./feedResponse";

const mocks = vi.hoisted(() => ({
  findCalendarFeedByTokenHash: vi.fn(),
  listCalendarFeedSources: vi.fn(),
  recordCalendarFeedAccess: vi.fn(),
  isRateLimited: vi.fn(),
}));

vi.mock("@/infrastructure/calendar-feeds/queries", () => ({
  findCalendarFeedByTokenHash: mocks.findCalendarFeedByTokenHash,
  listCalendarFeedSources: mocks.listCalendarFeedSources,
}));
vi.mock("@/application/calendar-feeds/mutations", () => ({
  recordCalendarFeedAccess: mocks.recordCalendarFeedAccess,
}));
vi.mock("@/infrastructure/rate-limits/rateLimiter", () => ({
  isRateLimited: mocks.isRateLimited,
}));

const TOKEN = "a".repeat(43);
const ENV = { DB: TEST_D1 };

function request(path: string) {
  return new Request(`https://canshi.app${path}`);
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.isRateLimited.mockResolvedValue(false);
  mocks.recordCalendarFeedAccess.mockResolvedValue(undefined);
  mocks.listCalendarFeedSources.mockResolvedValue({
    cats: [
      {
        id: "tama",
        name: "たま",
        birthDate: "2020-04-01",
        birthDatePrecision: "day",
      },
    ],
    cleaningTargets: [],
    hospitalVisits: [],
    medications: [],
  });
});

describe("respondCalendarFeed", () => {
  it("トークンの形が違えば、DB を読まずに 404 にする", async () => {
    const response = await respondCalendarFeed(
      request("/calendar/short.ics"),
      "short.ics",
      ENV,
      vi.fn(),
    );
    expect(response.status).toBe(404);
    expect(mocks.findCalendarFeedByTokenHash).not.toHaveBeenCalled();
  });

  it("トークンが見つからなければ 404 にする", async () => {
    mocks.findCalendarFeedByTokenHash.mockResolvedValue(null);
    const response = await respondCalendarFeed(
      request(`/calendar/${TOKEN}.ics`),
      `${TOKEN}.ics`,
      ENV,
      vi.fn(),
    );
    expect(response.status).toBe(404);
    expect(mocks.findCalendarFeedByTokenHash).toHaveBeenCalledWith(
      await hashCalendarFeedToken(TOKEN),
      ENV.DB,
    );
  });

  it("URL のユーザーごとに数え、超えたら 429 にする", async () => {
    mocks.findCalendarFeedByTokenHash.mockResolvedValue({
      id: "feed-1",
      userId: "user-1",
    });
    mocks.isRateLimited.mockResolvedValue(true);
    const response = await respondCalendarFeed(
      request(`/calendar/${TOKEN}.ics`),
      `${TOKEN}.ics`,
      ENV,
      vi.fn(),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(mocks.isRateLimited).toHaveBeenCalledWith(
      "calendar-feed",
      { userId: "user-1" },
      { env: ENV },
    );
    expect(mocks.listCalendarFeedSources).not.toHaveBeenCalled();
  });

  it("ユーザーの予定を iCalendar で返し、読んだ日時を後で記録する", async () => {
    mocks.findCalendarFeedByTokenHash.mockResolvedValue({
      id: "feed-1",
      userId: "user-1",
    });
    const defer = vi.fn();
    const response = await respondCalendarFeed(
      request(`/calendar/${TOKEN}.ics`),
      `${TOKEN}.ics`,
      ENV,
      defer,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/calendar; charset=utf-8",
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.listCalendarFeedSources).toHaveBeenCalledWith(
      "user-1",
      ENV.DB,
    );
    const body = await response.text();
    expect(body.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(body).toContain("SUMMARY:たまの誕生日\r\n");
    expect(body).toContain("URL:https://canshi.app/cats/tama\r\n");

    expect(mocks.recordCalendarFeedAccess).not.toHaveBeenCalled();
    expect(defer).toHaveBeenCalledTimes(1);
    await defer.mock.calls[0][0]();
    expect(mocks.recordCalendarFeedAccess).toHaveBeenCalledWith(
      await hashCalendarFeedToken(TOKEN),
      expect.any(Date),
      ENV.DB,
    );
  });

  it("拡張子のない URL でも返す", async () => {
    mocks.findCalendarFeedByTokenHash.mockResolvedValue({
      id: "feed-1",
      userId: "user-1",
    });
    const response = await respondCalendarFeed(
      request(`/calendar/${TOKEN}`),
      TOKEN,
      ENV,
      vi.fn(),
    );
    expect(response.status).toBe(200);
  });
});
