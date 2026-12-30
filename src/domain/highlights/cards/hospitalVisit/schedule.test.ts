import { describe, expect, it } from "vitest";
import type { HighlightHospitalVisit } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { hospitalVisit } from "@/testing/highlights/hospitalVisit";
import { HOSPITAL_VISIT_SCHEDULE_HIGHLIGHTS } from "./schedule";

const TODAY = "2026-12-22";

/** `date` の通院で、`next`（`YYYY-MM-DD HH:MM`）に次回の予約を取った */
const booked = (date: string, next: string) =>
  hospitalVisit(date, {
    nextVisitAt: new Date(`${next.replace(" ", "T")}:00Z`),
  });

const evaluate = (
  visits: HighlightHospitalVisit[],
  today = TODAY,
  time?: string,
) =>
  evaluateHighlightSet(HOSPITAL_VISIT_SCHEDULE_HIGHLIGHTS, {
    today,
    time,
    sources: { hospitalVisits: visits },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, ...args: Parameters<typeof evaluate>) =>
  evaluate(...args).find((highlight) => highlight.kind === kind);

it("予約もワクチンもなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
  expect(evaluate([hospitalVisit("2026-04-18")])).toEqual([]);
});

describe("予約の日を過ぎた", () => {
  const kind = "hospitalVisitOverdue";

  it("過ぎた日数と、予約の日を伝える", () => {
    expect(find(kind, [booked("2026-12-05", "2026-12-19 10:30")])).toEqual({
      kind,
      group: "attention",
      recordTypes: ["hospitalVisit"],
      recordedAt: new Date("2026-12-05T10:00:00Z"),
      text: "予約の日を3日過ぎましたが、通院の記録がありません。",
      chart: {
        type: "list",
        items: [
          { label: "次回の予約", valueText: "12月19日", isEmphasized: true },
        ],
      },
    });
  });

  it("予約の次の日から、14 日間だけ出す", () => {
    const visits = [booked("2026-12-05", "2026-12-19 10:30")];

    expect(find(kind, visits, "2026-12-19", "23:59")).toBe(undefined);
    expect(find(kind, visits, "2026-12-20")).toBeDefined();
    expect(find(kind, visits, "2027-01-02")?.text).toBe(
      "予約の日を14日過ぎましたが、通院の記録がありません。",
    );
    expect(find(kind, visits, "2027-01-03")).toBe(undefined);
  });

  it("予約の 7 日前より後に通院の記録があれば、予約どおりでなくても出さない", () => {
    const booking = booked("2026-12-05", "2026-12-19 10:30");

    for (const date of ["2026-12-12", "2026-12-19", "2026-12-21"]) {
      expect(find(kind, [booking, hospitalVisit(date)])).toBe(undefined);
    }
    expect(find(kind, [booking, hospitalVisit("2026-12-11")])).toBeDefined();
  });

  it("予約を書いた通院と、同じ日に分けて書いた記録は、予約の分とみなさない", () => {
    const booking = booked("2026-12-15", "2026-12-19 10:30");

    expect(find(kind, [booking, hospitalVisit("2026-12-15")])).toBeDefined();
    expect(find(kind, [booking, hospitalVisit("2026-12-16")])).toBe(undefined);
  });

  it("過ぎた予約がいくつもあれば、いちばん新しい予約を伝える", () => {
    expect(
      find(kind, [
        booked("2026-11-01", "2026-12-20 10:30"),
        booked("2026-11-08", "2026-12-15 10:30"),
      ])?.text,
    ).toBe("予約の日を2日過ぎましたが、通院の記録がありません。");
  });

  it("受診した日時より前の予約は、書きまちがいとみなす", () => {
    expect(find(kind, [booked("2026-12-20", "2026-12-19 10:30")])).toBe(
      undefined,
    );
  });
});

describe("次の通院", () => {
  const kind = "hospitalVisitUpcoming";

  it("予約の日までの日数を、予約を書いた通院の日からの線で伝える", () => {
    expect(find(kind, [booked("2026-12-15", "2027-01-12 10:30")])).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["hospitalVisit"],
      recordedAt: new Date("2026-12-15T10:00:00Z"),
      text: "次の通院は1月12日、あと21日です。",
      chart: {
        type: "progress",
        startLabel: "12月15日",
        currentLabel: "きょう",
        endLabel: "1月12日 10:30",
        progress: 7 / 28,
      },
    });
  });

  it("予約の 30 日前から出す", () => {
    expect(find(kind, [booked("2026-12-15", "2027-01-21 10:30")])?.text).toBe(
      "次の通院は1月21日、あと30日です。",
    );
    expect(find(kind, [booked("2026-12-15", "2027-01-22 10:30")])).toBe(
      undefined,
    );
  });

  it("当日は時刻を伝え、時刻を過ぎたら出さない", () => {
    const visits = [booked("2026-12-15", "2026-12-22 10:30")];

    expect(find(kind, visits, TODAY, "10:30")).toMatchObject({
      text: "次の通院は、きょうの10:30です。",
      chart: { progress: 1 },
    });
    expect(find(kind, visits, TODAY, "10:31")).toBe(undefined);
  });

  it("予約がいくつもあれば、いちばん早いものを伝え、急な通院では消えない", () => {
    expect(
      find(kind, [
        booked("2026-11-01", "2027-01-12 10:30"),
        booked("2026-12-01", "2026-12-25 09:00"),
        booked("2026-12-21", "2027-01-05 09:00"),
      ])?.text,
    ).toBe("次の通院は12月25日、あと3日です。");
  });

  it("予約を書いた日のうちの予約と、1 年以上前に書いた予約では、線を出さない", () => {
    expect(
      find(kind, [booked("2026-12-22", "2026-12-22 17:00")]),
    ).toMatchObject({ text: "次の通院は、きょうの17:00です。", chart: null });
    expect(
      find(kind, [booked("2025-12-28", "2026-12-28 10:00")]),
    ).toMatchObject({ chart: null });
    expect(
      find(kind, [booked("2025-12-29", "2026-12-28 10:00")]),
    ).toMatchObject({ chart: { type: "progress" } });
  });
});

describe("ワクチンの接種から", () => {
  const kind = "hospitalVisitVaccineElapsed";
  const vaccine = (date: string) =>
    hospitalVisit(date, { reason: "混合ワクチンの接種" });

  it("月数を、1 年後までの線で伝える", () => {
    expect(
      find(kind, [vaccine("2026-04-18"), hospitalVisit("2026-10-05")]),
    ).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["hospitalVisit"],
      recordedAt: new Date("2026-04-18T10:00:00Z"),
      text: "ワクチン接種から、8ヶ月たちました。",
      chart: {
        type: "progress",
        startLabel: "4月18日",
        currentLabel: "きょう",
        endLabel: "1年後",
        progress: 248 / 365,
      },
    });
  });

  it("半年後から出し、1 年を過ぎたら文だけにして、1 年 3 か月でやめる", () => {
    const visits = [vaccine("2026-04-18")];
    const at = (today: string) => find(kind, visits, today);

    expect(at("2026-10-17")).toBe(undefined);
    expect(at("2026-10-18")?.text).toBe("ワクチン接種から、6ヶ月たちました。");
    expect(at("2027-04-17")).toMatchObject({
      text: "ワクチン接種から、11ヶ月たちました。",
      chart: { type: "progress" },
    });
    expect(at("2027-04-18")).toMatchObject({
      text: "ワクチン接種から、1年たちました。",
      chart: null,
    });
    expect(at("2027-07-17")?.text).toBe(
      "ワクチン接種から、1年2ヶ月たちました。",
    );
    expect(at("2027-07-18")).toBe(undefined);
  });

  it("次のワクチンの記録があれば、新しいほうから数える", () => {
    expect(
      find(kind, [vaccine("2025-12-01"), vaccine("2026-06-20")])?.text,
    ).toBe("ワクチン接種から、6ヶ月たちました。");
    expect(find(kind, [vaccine("2025-12-01"), vaccine("2026-12-01")])).toBe(
      undefined,
    );
  });
});
