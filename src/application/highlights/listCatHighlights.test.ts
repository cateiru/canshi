// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catHighlightCaches, cats, hospitalVisits } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { SHAMPOO_HIGHLIGHTS } from "@/domain/highlights/cards/shampoo";
import type { Defer } from "@/shared/defer";
import { userActor } from "@/shared/recordActor";
import { insertHouseholds } from "@/testing/graphql/fixtures";
import {
  createShampooRecord,
  deleteShampooRecord,
  updateShampooRecord,
} from "../shampoo-records/mutations";
import { listCatHighlights } from "./listCatHighlights";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const CAT = "cat-1";
const actor = userActor({ id: "user-1" });
const NOW = new Date("2026-12-22T08:00:00Z");

let db: TestDb;
let queries: string[];

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  await insertHouseholds(db);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const shampoo = (performedDate: string) => ({
  performedDate,
  performedTime: "20:00",
});

/** 応答の後の処理を、`run` を呼ぶまで行わない */
function createDefer() {
  const tasks: (() => Promise<void>)[] = [];
  const defer: Defer = (task) => tasks.push(task);
  return {
    defer,
    run: async () => {
      for (const task of tasks.splice(0)) {
        await task();
      }
    },
  };
}

/** cat-1 のハイライトの文と、もとの記録から求めたか。求めたものは、応答の後に残す */
async function read({
  now = NOW,
  appVersion = "version-1",
  catId = CAT,
}: {
  now?: Date;
  appVersion?: string | null;
  catId?: string;
} = {}) {
  const { defer, run } = createDefer();
  queries.length = 0;
  const highlights = await listCatHighlights(
    [catId],
    { now, appVersion: appVersion ?? undefined, defer },
    TEST_D1,
  );
  const isEvaluated = queries.some((query) =>
    query.includes("shampoo_records"),
  );
  await run();
  return {
    texts: highlights.get(catId)?.map(({ text }) => text),
    isEvaluated,
  };
}

const elapsedText = (days: number) =>
  `前回のシャンプーから、${days}日たちました。`;

describe("前に求めたハイライト", () => {
  it("猫・記録・日付が変わらなければ、もとの記録を読まずに、同じものを返す", async () => {
    await createShampooRecord(CAT, shampoo("2026-10-08"), actor, TEST_D1);
    const readHighlights = async () => {
      const { defer, run } = createDefer();
      const highlights = await listCatHighlights(
        [CAT, "memorial"],
        { now: NOW, appVersion: "version-1", defer },
        TEST_D1,
      );
      await run();
      return Object.fromEntries(highlights);
    };
    const evaluated = await readHighlights();
    expect(evaluated[CAT]).not.toEqual([]);

    queries.length = 0;
    // メモリーへ移した猫のように、ハイライトが 1 件もなくても残す
    expect(await readHighlights()).toStrictEqual(evaluated);
    expect(queries).toHaveLength(1);
  });

  it("記録を追加・編集・削除すると、求め直す", async () => {
    expect(await read()).toEqual({ texts: [], isEvaluated: true });
    expect(await read()).toEqual({ texts: [], isEvaluated: false });

    const id = await createShampooRecord(
      CAT,
      shampoo("2026-10-08"),
      actor,
      TEST_D1,
    );
    expect((await read()).texts).toContain(elapsedText(75));
    expect((await read()).isEvaluated).toBe(false);

    await updateShampooRecord(
      CAT,
      id ?? "",
      shampoo("2026-10-09"),
      actor,
      TEST_D1,
    );
    expect((await read()).texts).toContain(elapsedText(74));

    await deleteShampooRecord(CAT, id ?? "", actor, TEST_D1);
    expect(await read()).toEqual({ texts: [], isEvaluated: true });
  });

  it("猫を編集すると、求め直す。ほかの家の猫を編集しても、求め直さない", async () => {
    await read();
    await db.update(cats).set({ name: "クロ" }).where(eq(cats.id, "other"));
    expect((await read()).isEvaluated).toBe(false);

    await db
      .update(cats)
      .set({ birthDate: "2020-12-22" })
      .where(eq(cats.id, CAT));
    expect((await read()).texts).toContain(
      "きょうは誕生日です。6歳になりました。",
    );
  });

  it("日付が変わると、求め直す", async () => {
    await createShampooRecord(CAT, shampoo("2026-10-08"), actor, TEST_D1);
    await read();

    const at = (now: string) => read({ now: new Date(now) });
    expect((await at("2026-12-22T23:59:59Z")).isEvaluated).toBe(false);
    expect((await at("2026-12-23T00:00:00Z")).texts).toContain(elapsedText(76));
  });

  it("日付が変わらなくても、時刻で中身が変わるときは、その時刻から求め直す", async () => {
    await db.insert(hospitalVisits).values({
      catId: CAT,
      visitedAt: new Date("2026-12-20T10:00:00Z"),
      reason: "爪切り",
      nextVisitAt: new Date("2026-12-22T10:30:00Z"),
    });
    const text = "次の通院は、きょうの10:30です。";
    expect((await read()).texts).toContain(text);

    const at = (time: string) => read({ now: new Date(`2026-12-22T${time}Z`) });
    expect((await at("10:29:59")).isEvaluated).toBe(false);
    expect((await at("10:30:00")).texts).toContain(text);
    expect((await at("10:30:01")).texts).not.toContain(text);
  });

  it("Worker の版が変わると、求め直す。版がわからなければ、残しも使いもしない", async () => {
    await read({ appVersion: null });
    expect(await db.select().from(catHighlightCaches)).toEqual([]);

    await read();
    expect((await read({ appVersion: null })).isEvaluated).toBe(true);
    expect((await read({ appVersion: "version-2" })).isEvaluated).toBe(true);
    expect((await read({ appVersion: "version-2" })).isEvaluated).toBe(false);
  });
});

describe("残さないとき", () => {
  it("もとの記録を読んでから残すまでに、記録が変わっていた・猫が削除されていた", async () => {
    const { defer, run } = createDefer();
    await listCatHighlights(
      [CAT, "other"],
      { now: NOW, appVersion: "version-1", defer },
      TEST_D1,
    );
    await createShampooRecord(CAT, shampoo("2026-10-08"), actor, TEST_D1);
    await db.delete(cats).where(eq(cats.id, "other"));
    await run();

    expect(await db.select().from(catHighlightCaches)).toEqual([]);
    expect((await read()).texts).toContain(elapsedText(75));
  });

  it("求められなかったカードがあった", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = vi
      .spyOn(SHAMPOO_HIGHLIGHTS, "evaluate")
      .mockImplementation((_sources, _context, onError) => {
        onError(new Error("不具合"), ["shampooElapsed"]);
        return [];
      });
    await createShampooRecord(CAT, shampoo("2026-10-08"), actor, TEST_D1);
    expect(await read()).toEqual({ texts: [], isEvaluated: true });

    failure.mockRestore();
    expect((await read()).texts).toContain(elapsedText(75));
  });
});

it("前に求めたものを使えない猫だけ、もとの記録を読む。削除された猫は含めない", async () => {
  await read();
  const highlights = await listCatHighlights(
    [CAT, "memorial", "deleted"],
    { now: NOW, appVersion: "version-1", defer: createDefer().defer },
    TEST_D1,
  );

  expect([...highlights.keys()]).toEqual([CAT, "memorial"]);
});
