import { expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { hospitalVisit } from "@/testing/highlights/hospitalVisit";
import { HOSPITAL_VISIT_VOMIT_HIGHLIGHTS } from "./hospitalVisitVomit";

const TODAY = "2026-12-22";
const TEXT = "通院のあと、嘔吐の記録はありません。";

const vomitVisit = (date: string) => hospitalVisit(date, { reason: "嘔吐" });

/** 14 日前の 10 時の、嘔吐が理由の通院 */
const VISIT = vomitVisit("2026-12-08");

/** `visits`・`vomits` は古い順に渡す */
const evaluate = (
  visits: ReturnType<typeof hospitalVisit>[],
  vomits: string[],
  today = TODAY,
) =>
  evaluateHighlightSet(HOSPITAL_VISIT_VOMIT_HIGHLIGHTS, {
    today,
    sources: {
      hospitalVisits: visits,
      vomitRecords: vomits.map((at) => ({
        occurredAt: new Date(`${at}:00Z`),
        hasBlood: false,
        hasForeignObject: false,
        lastFedAt: null,
      })),
    },
  });

const textOf = (...args: Parameters<typeof evaluate>) =>
  evaluate(...args).map(({ text }) => text);

/** 一覧の行。「通院の前の14日 3回」など */
const rowsOf = (...args: Parameters<typeof evaluate>) =>
  evaluate(...args).flatMap(({ chart }) =>
    chart?.type === "list"
      ? chart.items.map(({ label, valueText }) => `${label} ${valueText}`)
      : [],
  );

it("通院の前の 14 日にあった嘔吐が、通院のあとにないことを、一覧で伝える", () => {
  expect(
    evaluate(
      [VISIT],
      ["2026-11-24T00:00", "2026-12-07T20:00", "2026-12-08T09:59"],
    ),
  ).toEqual([
    {
      kind: "hospitalVisitVomitFree",
      group: "difference",
      recordTypes: ["hospitalVisit", "vomit"],
      recordedAt: VISIT.visitedAt,
      hides: [{ kind: "vomitElapsed" }, { kind: "vomitCountDecreased" }],
      text: TEXT,
      chart: {
        type: "list",
        items: [
          {
            label: "通院の前の14日",
            valueText: "3回",
            isEmphasized: false,
          },
          {
            label: "通院のあとの14日",
            valueText: "0回",
            isEmphasized: true,
          },
        ],
      },
    },
  ]);
});

it("通院の前の 14 日に嘔吐がなければ出さない", () => {
  expect(textOf([VISIT], [])).toEqual([]);
  expect(textOf([VISIT], ["2026-11-23T23:59"])).toEqual([]);
  expect(textOf([VISIT], ["2026-11-24T00:00"])).toEqual([TEXT]);
});

it("通院のあとに 1 回でも嘔吐があれば、同じ日でも出さない", () => {
  const before = "2026-12-07T20:00";

  expect(textOf([VISIT], [before, "2026-12-08T10:00"])).toEqual([TEXT]);
  expect(textOf([VISIT], [before, "2026-12-08T10:01"])).toEqual([]);
  expect(textOf([VISIT], [before, "2026-12-22T07:00"])).toEqual([]);
});

it("通院の 7 日後から、30 日間だけ出す。14 日たつまでは、たった日数を書く", () => {
  const rows = (today: string) => rowsOf([VISIT], ["2026-12-07T20:00"], today);

  expect(rows("2026-12-14")).toEqual([]);
  expect(rows("2026-12-15")).toEqual([
    "通院の前の14日 1回",
    "通院のあとの7日 0回",
  ]);
  expect(rows("2026-12-21")).toContain("通院のあとの13日 0回");
  expect(rows("2027-01-06")).toContain("通院のあとの14日 0回");
  expect(rows("2027-01-07")).toEqual([]);
});

it("症状がひもづく通院か、嘔吐が理由の通院だけを使う", () => {
  const texts = (values: Parameters<typeof hospitalVisit>[1]) =>
    textOf([hospitalVisit("2026-12-08", values)], ["2026-12-07T20:00"]);

  expect(texts({ reason: "定期検診" })).toEqual([]);
  expect(texts({ reason: "吐き気がある" })).toEqual([TEXT]);
  expect(texts({ reason: "再診", symptomType: "食欲不振" })).toEqual([TEXT]);
});

it("通院がいくつもあれば、条件を満たすいちばん新しいものにする", () => {
  const vomits = ["2026-11-30T08:00", "2026-12-07T20:00"];

  // 新しい通院の前の 14 日には、1 回だけ
  expect(evaluate([VISIT, vomitVisit("2026-12-15")], vomits)).toMatchObject([
    {
      recordedAt: new Date("2026-12-15T10:00:00Z"),
      chart: { items: [{ valueText: "1回" }, { label: "通院のあとの7日" }] },
    },
  ]);
  // まだ 7 日たっていない通院と、関わりのない通院は飛ばす
  expect(
    evaluate(
      [VISIT, hospitalVisit("2026-12-14"), vomitVisit("2026-12-16")],
      vomits,
    ),
  ).toMatchObject([{ recordedAt: VISIT.visitedAt }]);
});
