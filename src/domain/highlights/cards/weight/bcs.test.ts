import { describe, expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { weightRecord } from "@/testing/highlights/weightRecord";
import { WEIGHT_BCS_HIGHLIGHTS } from "./bcs";

const TODAY = "2026-12-22";

type BcsRecord = [date: string, bcs: number | null, time?: string];

/** 指定した種類のカード。出ていなければ undefined。`records` は古い順に渡す */
const find = (kind: string, ...records: BcsRecord[]) =>
  evaluateHighlightSet(WEIGHT_BCS_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      weightRecords: records.map(([date, bcs, time]) =>
        weightRecord(date, 4.2, time, { bcs }),
      ),
    },
  }).find((highlight) => highlight.kind === kind);

describe("BCS の変化", () => {
  const kind = "weightBcsChanged";

  it("前回と違う BCS になったら、前回と今回の段階を出す", () => {
    expect(find(kind, ["2026-11-20", 3], [TODAY, 4])).toEqual({
      kind,
      group: "attention",
      recordTypes: ["weight"],
      recordedAt: new Date(`${TODAY}T19:00:00Z`),
      text: "BCSが、3（理想体重）から4（やや肥満）になりました。",
      chart: {
        type: "bcs",
        score: 4,
        previousScore: 3,
        note: "点線が前回（3）、塗りが今回（4）",
      },
    });
    expect(find(kind, ["2026-11-20", 3], [TODAY, 3])).toBe(undefined);
    expect(find(kind, [TODAY, 3])).toBe(undefined);
  });

  it("BCS を入力していない記録は、とばして比べる", () => {
    expect(
      find(
        kind,
        ["2026-10-20", 3],
        ["2026-11-20", null],
        [TODAY, 2, "08:00"],
        [TODAY, null, "19:00"],
      )?.text,
    ).toBe("BCSが、3（理想体重）から2（やや痩せ）になりました。");
    expect(find(kind, ["2026-11-20", null], [TODAY, null])).toBe(undefined);
  });

  it("同じ日に付け直したら、最後の 1 回だけを使う", () => {
    expect(find(kind, [TODAY, 3, "08:00"], [TODAY, 4, "19:00"])).toBe(
      undefined,
    );
  });

  it("変わった日から 7 日間だけ出す", () => {
    expect(find(kind, ["2026-11-20", 3], ["2026-12-15", 4])).toBe(undefined);
    expect(find(kind, ["2026-11-20", 3], ["2026-12-16", 4])).not.toBe(
      undefined,
    );
  });
});

describe("同じ BCS が続いている", () => {
  const kind = "weightBcsSteady";

  it("半年前から 3 回以上続けて同じなら出す", () => {
    expect(
      find(
        kind,
        ["2026-05-01", 4],
        ["2026-06-20", 3],
        ["2026-09-20", 3],
        ["2026-10-20", null],
        ["2026-12-20", 3],
      ),
    ).toMatchObject({
      group: "habit",
      recordedAt: new Date("2026-12-20T19:00:00Z"),
      text: "BCSは、この半年ずっと3（理想体重）です。",
      chart: {
        type: "bcs",
        score: 3,
        previousScore: null,
        note: "塗りが、この半年の記録",
      },
    });
  });

  it("途中で変わっていれば、変わってからの回数と月数で決める", () => {
    const records: BcsRecord[] = [
      ["2026-06-20", 3],
      ["2026-08-20", 4],
      ["2026-10-20", 3],
      ["2026-11-20", 3],
    ];

    expect(find(kind, ...records)).toBe(undefined);
    expect(find(kind, ...records, [TODAY, 3])?.text).toBe(
      "BCSは、この2ヶ月ずっと3（理想体重）です。",
    );
  });

  it("続いている期間が 1 か月に満たなければ出さない", () => {
    const rest: BcsRecord[] = [
      ["2026-12-10", 3],
      [TODAY, 3],
    ];

    expect(find(kind, ["2026-11-23", 3], ...rest)).toBe(undefined);
    expect(find(kind, ["2026-11-22", 3], ...rest)?.text).toBe(
      "BCSは、この1ヶ月ずっと3（理想体重）です。",
    );
  });

  it("7 か月より前の記録は、3 回に数えない", () => {
    const rest: BcsRecord[] = [
      ["2026-09-20", 3],
      [TODAY, 3],
    ];

    expect(find(kind, ["2026-05-21", 3], ...rest)).toBe(undefined);
    expect(find(kind, ["2026-05-22", 3], ...rest)).not.toBe(undefined);
  });

  it("2 か月以上 BCS を付けていなければ出さない", () => {
    const records: BcsRecord[] = [
      ["2026-07-20", 3],
      ["2026-08-20", 3],
    ];

    expect(find(kind, ...records, ["2026-10-21", 3])).toBe(undefined);
    expect(find(kind, ...records, ["2026-10-22", 3])).not.toBe(undefined);
  });
});
