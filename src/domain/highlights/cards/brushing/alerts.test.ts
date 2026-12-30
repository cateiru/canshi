import { describe, expect, it } from "vitest";
import type { BrushingShedAmount } from "@/db/schema";
import type { HighlightBrushingRecord } from "@/domain/highlights/sources";
import { brushingRecord } from "@/testing/highlights/brushingRecord";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { BRUSHING_ALERT_HIGHLIGHTS } from "./alerts";

const TODAY = "2026-12-22";

const evaluate = (records: HighlightBrushingRecord[], today = TODAY) =>
  evaluateHighlightSet(BRUSHING_ALERT_HIGHLIGHTS, {
    today,
    sources: { brushingRecords: records },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, ...args: Parameters<typeof evaluate>) =>
  evaluate(...args).find((highlight) => highlight.kind === kind);

it("記録がなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
});

describe("皮ふに気になるところ", () => {
  const kind = "brushingSkinIssue";
  const issue = (date: string) => brushingRecord(date, { hasSkinIssue: true });

  it("この 30 日の回数を、日ごとの帯で伝える", () => {
    const highlight = find(kind, [
      brushingRecord("2026-12-10"),
      issue("2026-12-17"),
      brushingRecord("2026-12-20"),
    ]);

    expect(highlight).toMatchObject({
      group: "attention",
      recordTypes: ["brushing"],
      recordedAt: new Date("2026-12-17T20:00:00Z"),
      text: "皮ふに気になるところが、この30日で1回ありました。",
      chart: {
        type: "day",
        startLabel: "11月23日",
        endLabel: "きょう",
        markedLabel: "12月17日",
      },
    });
  });

  it("30 日より前の記録は数えない", () => {
    expect(find(kind, [issue("2026-11-23")])).toBeDefined();
    expect(find(kind, [issue("2026-11-22")])).toBe(undefined);
  });
});

describe("毛玉", () => {
  const kind = "brushingMats";
  const mats = (date: string) => brushingRecord(date, { hasMats: true });

  it("この 30 日に 2 回以上あれば出す", () => {
    expect(find(kind, [mats("2026-11-22"), mats("2026-12-20")])).toBe(
      undefined,
    );
    expect(find(kind, [mats("2026-11-23"), mats("2026-12-20")])).toMatchObject({
      group: "attention",
      recordTypes: ["brushing"],
      text: "毛玉が、この30日で2回ありました。",
      chart: { type: "day", markedLabel: null },
    });
  });
});

describe("抜け毛の「多い」日が続いている", () => {
  const kind = "brushingHeavyShedding";
  /** `days` は 12 月の日にち */
  const shed = (shedAmount: BrushingShedAmount | null, ...days: number[]) =>
    days.map((day) =>
      brushingRecord(`2026-12-${String(day).padStart(2, "0")}`, { shedAmount }),
    );

  it("続いている「多い」と、その前に続いていた回数を、割合の帯で伝える", () => {
    expect(
      find(kind, [
        ...shed("more", 1),
        ...shed("usual", 4),
        ...shed("less", 6),
        ...shed("usual", 8),
        ...shed("more", 12, 15, 20),
      ]),
    ).toEqual({
      kind,
      group: "difference",
      recordTypes: ["brushing"],
      recordedAt: new Date("2026-12-20T20:00:00Z"),
      text: "抜け毛が「多い」日が、続いています。",
      chart: {
        type: "share",
        segments: [
          { label: "多い", value: 3, valueText: "3回", isEmphasized: true },
          {
            label: "いつも通り",
            value: 2,
            valueText: "2回",
            isEmphasized: false,
          },
          { label: "少ない", value: 1, valueText: "1回", isEmphasized: false },
        ],
      },
    });
  });

  it("3 日続いたら出し、同じ日の記録は 1 日と数える", () => {
    expect(find(kind, shed("more", 15, 20, 20))).toBe(undefined);
    expect(find(kind, shed("more", 12, 15, 20, 20))).toMatchObject({
      chart: { segments: [{ label: "多い", valueText: "4回" }] },
    });
  });

  it("量を入力していない記録は飛ばし、ほかの量をはさんだら数え直す", () => {
    expect(
      find(kind, [
        ...shed("more", 12, 15),
        ...shed(null, 17),
        ...shed("more", 20),
        ...shed(null, 21),
      ]),
    ).toBeDefined();
    expect(
      find(kind, [
        ...shed("more", 12, 15),
        ...shed("less", 17),
        ...shed("more", 20),
      ]),
    ).toBe(undefined);
    expect(
      find(kind, [...shed("more", 12, 15, 17), ...shed("usual", 20)]),
    ).toBe(undefined);
  });

  it("最後の記録から 14 日間だけ出す", () => {
    const records = shed("more", 12, 15, 20);

    expect(find(kind, records, "2027-01-02")).toBeDefined();
    expect(find(kind, records, "2027-01-03")).toBe(undefined);
  });
});

describe("前回からの間隔", () => {
  const kind = "brushingIntervalExceeded";
  /** `last` の日まで、`interval` 日ごとに `count` 回 */
  const every = (interval: number, count: number, last = "2026-12-13") =>
    Array.from({ length: count }, (_, index) => {
      const at = new Date(`${last}T00:00:00Z`);
      at.setUTCDate(at.getUTCDate() - interval * (count - 1 - index));
      return brushingRecord(at.toISOString().slice(0, 10));
    });

  it("ふだんの間隔より長くたったことを、2 本の横棒で伝える", () => {
    expect(find(kind, every(4, 5))).toEqual({
      kind,
      group: "difference",
      recordTypes: ["brushing"],
      recordedAt: new Date("2026-12-13T20:00:00Z"),
      text: "前回から9日。いつもの間隔より5日長めです。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              { label: "今回", value: 9, valueText: "9日", isEmphasized: true },
              {
                label: "ふだん",
                value: 4,
                valueText: "4日",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: null,
      },
    });
  });

  it("記録のある日が 5 日に満たなければ出さない", () => {
    expect(find(kind, every(4, 4))).toBe(undefined);
    // 同じ日の記録は 1 日と数える
    expect(find(kind, [...every(4, 4), brushingRecord("2026-12-13")])).toBe(
      undefined,
    );
  });

  it.each([
    { interval: 1, shownFrom: "2026-12-16" },
    { interval: 4, shownFrom: "2026-12-19" },
    { interval: 7, shownFrom: "2026-12-24" },
  ])(
    "$interval 日ごとなら、2 日以上、かつ間隔の半分以上長くなった日から出す",
    ({ interval, shownFrom }) => {
      const records = every(interval, 5);
      const dayBefore = new Date(`${shownFrom}T00:00:00Z`);
      dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);

      expect(find(kind, records, shownFrom)).toBeDefined();
      expect(find(kind, records, dayBefore.toISOString().slice(0, 10))).toBe(
        undefined,
      );
    },
  );

  it("長くなってから 30 日間だけ出す", () => {
    const records = every(4, 5);

    expect(find(kind, records, "2027-01-17")).toBeDefined();
    expect(find(kind, records, "2027-01-18")).toBe(undefined);
  });
});
