// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cats,
  notificationSettings,
  shampooRecords,
  type User,
} from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import { SHAMPOO_HIGHLIGHTS } from "@/domain/highlights/cards/shampoo";
import { errorCodeOf, executeGraphql } from "@/testing/graphql/executeGraphql";
import { insertHouseholds } from "@/testing/graphql/fixtures";
import { ALL_CHART_FIELDS } from "@/testing/highlights/chartFields";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;

beforeEach(async () => {
  // 日本時間の 2026-12-22 08:00。UTC ではまだ前の日
  vi.useFakeTimers({
    now: new Date("2026-12-21T23:00:00Z"),
    toFake: ["Date"],
  });
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
});

afterEach(() => {
  vi.useRealTimers();
});

const insertShampoos = (
  catId: string,
  dates: string[],
  values: Partial<typeof shampooRecords.$inferInsert> = {},
) =>
  db.insert(shampooRecords).values(
    dates.map((date) => ({
      catId,
      performedAt: new Date(`${date}T20:00:00Z`),
      ...values,
    })),
  );

/** 73 日・67 日あいているため、ふだんの間隔は 70 日。きょうは、最後のシャンプーから 44 日 */
const DATES = ["2026-06-21", "2026-09-02", "2026-11-08"];

/** シャンプーの時期の通知を、前回から 1 か月たったら出す設定 */
const enableElapsed = (catId: string, isEnabled = true) =>
  db.insert(notificationSettings).values({
    catId,
    kind: "shampoo_elapsed",
    isEnabled,
    params: { months: 1 },
  });

async function readTexts(catId = "cat-1", args = ""): Promise<string[]> {
  const { data, errors } = await executeGraphql(
    user,
    `query ($catId: ID!) { cat(id: $catId) { highlights${args} { text } } }`,
    { catId },
  );
  expect(errors).toBe(undefined);
  return data.cat.highlights.map(({ text }: { text: string }) => text);
}

const ELAPSED_TEXT = "前回のシャンプーから、44日たちました。";
const YEAR_COUNT_TEXT = "ことしは3回シャンプーしました。";
const USUAL_INTERVAL_TEXT = "平均70日ごとに、シャンプーしています。";

describe("Cat.highlights", () => {
  it("種類・まとまり・もとになる記録・文・グラフを、見せたい順に返す", async () => {
    await insertShampoos("cat-1", DATES);
    await enableElapsed("cat-1");

    const { data, errors } = await executeGraphql(
      user,
      `{ cat(id: "cat-1") { highlights {
        kind group recordTypes text chart { __typename ${ALL_CHART_FIELDS} }
      } } }`,
    );

    expect(errors).toBe(undefined);
    const shampoo = { recordTypes: ["SHAMPOO"] };
    expect(data.cat.highlights).toMatchObject([
      {
        ...shampoo,
        kind: "shampooElapsed",
        group: "MILESTONE",
        text: ELAPSED_TEXT,
        chart: {
          __typename: "HighlightProgressChart",
          endLabel: "いつも 70日",
        },
      },
      {
        ...shampoo,
        kind: "shampooYearCount",
        group: "HABIT",
        text: YEAR_COUNT_TEXT,
        chart: { __typename: "HighlightColumnChart", average: null },
      },
      {
        ...shampoo,
        kind: "shampooUsualInterval",
        group: "HABIT",
        text: USUAL_INTERVAL_TEXT,
        chart: {
          __typename: "HighlightComparisonChart",
          groups: [{ bars: [{ valueText: "67日" }, { valueText: "73日" }] }],
        },
      },
    ]);
  });

  it("first で、先頭の何件かだけを読める", async () => {
    await insertShampoos("cat-1", DATES);

    expect(await readTexts("cat-1", "(first: 1)")).toEqual([YEAR_COUNT_TEXT]);
    expect(await readTexts("cat-1", "(first: 10)")).toEqual([
      YEAR_COUNT_TEXT,
      USUAL_INTERVAL_TEXT,
    ]);
    const { data, errors } = await executeGraphql(
      user,
      `{ cat(id: "cat-1") { id highlights(first: 0) { text } } }`,
    );
    expect(errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: { first: ["件数は 1 以上で指定してください"] },
    });
    // ハイライトを読めなくても、ねこのほかの項目は返す
    expect(data.cat).toEqual({ id: "cat-1", highlights: null });
  });

  it("日付は日本時間で数え、日付が変わると出すカードも変わる", async () => {
    await insertShampoos("cat-1", ["2026-11-22"]);
    await enableElapsed("cat-1");

    expect(await readTexts()).toEqual([
      "前回のシャンプーから、30日たちました。",
    ]);
    // 日本時間の 2026-12-21 23:59。設定した 1 か月に、あと 1 日足りない
    vi.setSystemTime(new Date("2026-12-21T14:59:00Z"));
    expect(await readTexts()).toEqual([]);
  });

  it("通知の設定がなければ既定の 2 か月で数え、オフなら出さない", async () => {
    await insertShampoos("cat-1", ["2026-10-22"]);
    expect(await readTexts()).toEqual([
      "前回のシャンプーから、61日たちました。",
    ]);

    await enableElapsed("cat-1", false);
    expect(await readTexts()).toEqual([]);
  });

  it("削除した記録・先の日付の記録は数えない", async () => {
    await insertShampoos("cat-1", DATES);
    await insertShampoos("cat-1", ["2026-12-01"], { deletedAt: new Date() });
    await insertShampoos("cat-1", ["2026-12-23"]);

    expect(await readTexts()).toEqual([YEAR_COUNT_TEXT, USUAL_INTERVAL_TEXT]);
  });

  it("記録のないねこ・メモリーへ移したねこでは、空になる", async () => {
    await insertShampoos("memorial", DATES);

    expect(await readTexts()).toEqual([]);
    expect(await readTexts("memorial")).toEqual([]);
  });

  it("求められないカードがあっても、ほかのカードは返し、エラーをログに残す", async () => {
    await insertShampoos("cat-1", DATES);
    const error = new Error("不具合");
    const consoleError = vi.spyOn(console, "error").mockReturnValue();
    const { evaluate } = SHAMPOO_HIGHLIGHTS;
    const evaluateMock = vi
      .spyOn(SHAMPOO_HIGHLIGHTS, "evaluate")
      .mockImplementation((sources, context, onError) => {
        onError(error, ["broken"]);
        return evaluate(sources, context, onError);
      });

    expect(await readTexts()).toEqual([YEAR_COUNT_TEXT, USUAL_INTERVAL_TEXT]);
    expect(consoleError).toHaveBeenCalledWith(
      "ハイライトの一部を求められませんでした",
      { catId: "cat-1", kinds: ["broken"] },
      error,
    );
    evaluateMock.mockRestore();
    consoleError.mockRestore();
  });

  it("別の家のねこのハイライトは読めない", async () => {
    await insertShampoos("other", DATES);
    const READ = `query ($id: ID!) { cat(id: $id) { highlights { text } } }`;

    const result = await executeGraphql(user, READ, { id: "other" });

    expect(errorCodeOf(result)).toBe("NOT_FOUND");
    expect(result).toEqual(await executeGraphql(user, READ, { id: "missing" }));
    const { data } = await executeGraphql(
      user,
      "{ cats { id highlights { text } } }",
    );
    expect(data.cats).toHaveLength(2);
    expect(data.cats).toEqual(
      expect.arrayContaining([
        { id: "cat-1", highlights: [] },
        { id: "memorial", highlights: [] },
      ]),
    );
  });

  it("1 回の往復でまとめて読み、ねこが増えても D1 の読み取りは増えない", async () => {
    const batch = vi.spyOn(db, "batch");
    const readAll = async () => {
      queries.length = 0;
      batch.mockClear();
      const { data, errors } = await executeGraphql(
        user,
        `{ cats {
          id
          first: highlights(first: 1) { text }
          highlights { text }
        } }`,
      );
      expect(errors).toBe(undefined);
      expect(batch).toHaveBeenCalledTimes(1);
      return { cats: data.cats, queryCount: queries.length };
    };
    await insertShampoos("cat-1", DATES);
    const before = await readAll();

    const added = ["added-1", "added-2"];
    await db.insert(cats).values(
      added.map((id) => ({
        id,
        name: id,
        sex: "female" as const,
        householdId: "house-1",
      })),
    );
    await insertShampoos("added-1", DATES.slice(1));
    const after = await readAll();

    expect(after.queryCount).toBe(before.queryCount);
    const byId = new Map(
      after.cats.map((cat: { id: string }) => [cat.id, cat]),
    );
    expect(byId.get("cat-1")).toMatchObject({
      first: [{ text: YEAR_COUNT_TEXT }],
      highlights: [{ text: YEAR_COUNT_TEXT }, { text: USUAL_INTERVAL_TEXT }],
    });
    expect(byId.get("added-1")).toMatchObject({
      highlights: [{ text: "ことしは2回シャンプーしました。" }],
    });
    expect(byId.get("added-2")).toMatchObject({ highlights: [] });
  });
});
