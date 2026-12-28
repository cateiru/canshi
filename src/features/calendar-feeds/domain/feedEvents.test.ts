import { describe, expect, it } from "vitest";
import {
  buildCalendarFeedEvents,
  type CalendarFeedSources,
} from "./feedEvents";

const ORIGIN = "https://canshi.app";
/** 日本時間 2026/12/5 08:00（実UTCでは 12/4 23:00） */
const NOW = new Date("2026-12-04T23:00:00.000Z");

function sources(overrides: Partial<CalendarFeedSources>): CalendarFeedSources {
  return {
    cats: [
      {
        id: "tama",
        name: "たま",
        birthDate: null,
        birthDatePrecision: "day",
      },
    ],
    cleaningTargets: [],
    hospitalVisits: [],
    medications: [],
    ...overrides,
  };
}

function build(overrides: Partial<CalendarFeedSources>) {
  return buildCalendarFeedEvents(sources(overrides), ORIGIN, NOW);
}

describe("buildCalendarFeedEvents", () => {
  describe("掃除", () => {
    const target = {
      id: "toilet",
      catId: "tama",
      name: "猫砂",
      frequencyValue: 7,
      frequencyUnit: "days" as const,
    };

    it("前回の実施日に頻度を足した日を、終日の予定にする", () => {
      const events = build({
        cleaningTargets: [
          {
            ...target,
            // 日本時間 12/1 23:30 に実施（naive UTC）
            lastPerformedAt: new Date("2026-12-01T23:30:00.000Z"),
          },
        ],
      });
      expect(events).toEqual([
        {
          uid: "cleaning-toilet@canshi.app",
          summary: "たまの猫砂のお手入れ",
          url: "https://canshi.app/cats/tama/cleaning/targets/toilet/records",
          start: { kind: "date", date: "2026-12-08" },
          end: { kind: "date", date: "2026-12-09" },
        },
      ]);
    });

    it("予定日を過ぎても実施していなければ、過ぎた予定日のまま出す", () => {
      const [event] = build({
        cleaningTargets: [
          {
            ...target,
            lastPerformedAt: new Date("2026-11-20T10:00:00.000Z"),
          },
        ],
      });
      expect(event.start).toEqual({ kind: "date", date: "2026-11-27" });
    });

    it("一度も実施していない対象は出さない", () => {
      expect(
        build({ cleaningTargets: [{ ...target, lastPerformedAt: null }] }),
      ).toEqual([]);
    });

    it("月ごとの対象は暦月で足す", () => {
      const [event] = build({
        cleaningTargets: [
          {
            ...target,
            frequencyValue: 1,
            frequencyUnit: "months",
            lastPerformedAt: new Date("2026-11-15T10:00:00.000Z"),
          },
        ],
      });
      expect(event.start).toEqual({ kind: "date", date: "2026-12-15" });
    });
  });

  describe("通院", () => {
    it("次回の受診予定を、日本時間の時刻を実際の日時にした、終わりのない予定にする", () => {
      const events = build({
        hospitalVisits: [
          {
            catId: "tama",
            // 日本時間 12/10 10:30（naive UTC）
            nextVisitAt: new Date("2026-12-10T10:30:00.000Z"),
          },
        ],
      });
      expect(events).toEqual([
        {
          uid: "hospital-visit-tama-20261210T013000Z@canshi.app",
          summary: "たまの通院",
          url: "https://canshi.app/cats/tama/hospital-visits",
          start: {
            kind: "dateTime",
            at: new Date("2026-12-10T01:30:00.000Z"),
          },
        },
      ]);
    });

    it("今日（日本時間）の予定は、時刻が過ぎていても出し、昨日までの予定は出さない", () => {
      const events = build({
        hospitalVisits: [
          // 日本時間 12/5 07:00（今日・過ぎた時刻）
          { catId: "tama", nextVisitAt: new Date("2026-12-05T07:00:00.000Z") },
          // 日本時間 12/4 20:00（昨日）
          { catId: "tama", nextVisitAt: new Date("2026-12-04T20:00:00.000Z") },
        ],
      });
      expect(events.map((event) => event.start)).toEqual([
        { kind: "dateTime", at: new Date("2026-12-04T22:00:00.000Z") },
      ]);
    });

    it("同じねこの同じ日時の予定は 1 つにまとめる", () => {
      const nextVisitAt = new Date("2026-12-10T10:30:00.000Z");
      const events = build({
        cats: [
          {
            id: "tama",
            name: "たま",
            birthDate: null,
            birthDatePrecision: "day",
          },
          {
            id: "sora",
            name: "そら",
            birthDate: null,
            birthDatePrecision: "day",
          },
        ],
        hospitalVisits: [
          { catId: "tama", nextVisitAt },
          { catId: "tama", nextVisitAt },
          { catId: "sora", nextVisitAt },
        ],
      });
      expect(events.map((event) => event.summary)).toEqual([
        "たまの通院",
        "そらの通院",
      ]);
    });
  });

  describe("服薬", () => {
    const medication = {
      id: "med-1",
      catId: "tama",
      name: "抗生剤",
      startDate: "2026-12-01",
      endDate: "2026-12-07",
      archivedAt: null,
    };

    it("服用中の服薬予定を、開始日から終了予定日までの終日の予定にする", () => {
      expect(build({ medications: [medication] })).toEqual([
        {
          uid: "medication-med-1@canshi.app",
          summary: "たまの服薬（抗生剤）",
          url: "https://canshi.app/cats/tama/medications",
          start: { kind: "date", date: "2026-12-01" },
          end: { kind: "date", date: "2026-12-08" },
        },
      ]);
    });

    it("終了予定日が今日（日本時間）なら出し、過ぎていれば出さない", () => {
      expect(
        build({ medications: [{ ...medication, endDate: "2026-12-05" }] }),
      ).toHaveLength(1);
      expect(
        build({ medications: [{ ...medication, endDate: "2026-12-04" }] }),
      ).toEqual([]);
    });

    it("服薬歴へ移したものは出さない", () => {
      expect(
        build({
          medications: [
            { ...medication, archivedAt: new Date("2026-12-03T00:00:00Z") },
          ],
        }),
      ).toEqual([]);
    });

    it("終了予定日のないものは出さない", () => {
      expect(
        build({ medications: [{ ...medication, endDate: null }] }),
      ).toEqual([]);
    });
  });

  describe("誕生日", () => {
    it("生年月日を日まで登録したねこの誕生日を、毎年の予定にする", () => {
      const events = build({
        cats: [
          {
            id: "tama",
            name: "たま",
            birthDate: "2020-04-01",
            birthDatePrecision: "day",
          },
        ],
      });
      expect(events).toEqual([
        {
          uid: "birthday-tama@canshi.app",
          summary: "たまの誕生日",
          url: "https://canshi.app/cats/tama",
          start: { kind: "date", date: "2020-04-01" },
          end: { kind: "date", date: "2020-04-02" },
          rrule: "FREQ=YEARLY",
        },
      ]);
    });

    it("2/29 生まれは、うるう年でない年は 2/28 になる規則にする", () => {
      const [event] = build({
        cats: [
          {
            id: "tama",
            name: "たま",
            birthDate: "2024-02-29",
            birthDatePrecision: "day",
          },
        ],
      });
      expect(event.rrule).toBe("FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1");
    });

    it.each(["year", "month"] as const)(
      "生年月日の精度が %s のねこは出さない",
      (birthDatePrecision) => {
        expect(
          build({
            cats: [
              {
                id: "tama",
                name: "たま",
                birthDate: "2020-01-01",
                birthDatePrecision,
              },
            ],
          }),
        ).toEqual([]);
      },
    );
  });

  it("ねこの一覧にない（メモリーへ移した）ねこの予定は出さない", () => {
    expect(
      build({
        cats: [],
        cleaningTargets: [
          {
            id: "toilet",
            catId: "tama",
            name: "猫砂",
            frequencyValue: 7,
            frequencyUnit: "days",
            lastPerformedAt: new Date("2026-12-01T10:00:00.000Z"),
          },
        ],
        hospitalVisits: [
          { catId: "tama", nextVisitAt: new Date("2026-12-10T10:30:00.000Z") },
        ],
        medications: [
          {
            id: "med-1",
            catId: "tama",
            name: "抗生剤",
            startDate: "2026-12-01",
            endDate: "2026-12-07",
            archivedAt: null,
          },
        ],
      }),
    ).toEqual([]);
  });
});
