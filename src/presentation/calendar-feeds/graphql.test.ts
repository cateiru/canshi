// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  issueCalendarFeed,
  recordCalendarFeedAccess,
} from "@/application/calendar-feeds/mutations";
import type { User } from "@/db/schema";
import { createTestDb, TEST_D1 } from "@/db/testing/testDb";
import {
  hashCalendarFeedToken,
  readCalendarFeedToken,
} from "@/domain/calendar-feeds/calendarFeed";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { findCalendarFeedByTokenHash } from "@/infrastructure/calendar-feeds/queries";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let user: User;

beforeEach(async () => {
  const { db } = await createTestDb();
  ({ user } = await insertHouseholds(db));
  await issueCalendarFeed("user-2", TEST_D1);
});

const FEED = "id issuedAt lastAccessedAt";
const read = async () =>
  (await executeGraphql(user, `{ viewer { calendarFeed { ${FEED} } } }`)).data
    .viewer.calendarFeed;
const issue = (options = {}) =>
  executeGraphql(
    user,
    `mutation { issueCalendarFeed { url calendarFeed { ${FEED} } } }`,
    {},
    options,
  );
const remove = async () =>
  (await executeGraphql(user, "mutation { deleteCalendarFeed }")).data
    .deleteCalendarFeed;

/** URL に含めたトークンから、だれの購読 URL かを調べる */
async function ownerOf(url: string) {
  const token = readCalendarFeedToken(url.split("/").at(-1) ?? "");
  const tokenHash = await hashCalendarFeedToken(token ?? "");
  return {
    tokenHash,
    userId: (await findCalendarFeedByTokenHash(tokenHash, TEST_D1))?.userId,
  };
}

describe("カレンダーの購読 URL", () => {
  it("発行したときにだけ URL を返し、読まれた日時を後から読める", async () => {
    expect(await read()).toBeNull();

    const { data } = await issue();
    const { url, calendarFeed } = data.issueCalendarFeed;
    expect(url).toMatch(/^https:\/\/canshi\.test\/calendar\/[\w-]{43}\.ics$/);
    expect(calendarFeed).toEqual({
      id: expect.any(String),
      issuedAt: expect.any(String),
      lastAccessedAt: null,
    });
    expect(await read()).toEqual(calendarFeed);

    const { tokenHash, userId } = await ownerOf(url);
    expect(userId).toBe("user-1");
    await recordCalendarFeedAccess(
      tokenHash,
      new Date("2026-12-24T00:00:00Z"),
      TEST_D1,
    );
    expect((await read()).lastAccessedAt).toBe("2026-12-24T00:00:00.000Z");
  });

  it("作り直すと、前の URL は使えなくなる", async () => {
    const first = (await issue()).data.issueCalendarFeed;
    const second = (await issue()).data.issueCalendarFeed;
    expect((await ownerOf(first.url)).userId).toBeUndefined();
    expect((await ownerOf(second.url)).userId).toBe("user-1");
  });

  it("停止すると、URL は使えなくなる。ほかのユーザーのものは変わらない", async () => {
    const { url } = (await issue()).data.issueCalendarFeed;
    expect(await remove()).toBe(true);
    expect(await read()).toBeNull();
    expect((await ownerOf(url)).userId).toBeUndefined();
    expect(await remove()).toBe(false);
  });

  it("短い時間に集中したら断る", async () => {
    const result = await issue({
      env: { ACTION_RATE_LIMITER: { limit: async () => ({ success: false }) } },
    });
    expect(errorCodeOf(result)).toBe("RATE_LIMITED");
    expect(await read()).toBeNull();
  });
});
