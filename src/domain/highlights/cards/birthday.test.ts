import { describe, expect, it } from "vitest";
import { getBirthdayMilestone } from "@/domain/cats/birthday";
import {
  addDays,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { BIRTHDAY_HIGHLIGHTS } from "./birthday";

type Options = Omit<Parameters<typeof evaluateHighlightSet>[1], "today">;

/** `birthDate` に生まれた猫の、`today` のハイライト。生年月日は日までわかっている */
const evaluate = (
  birthDate: string | null,
  today: string,
  { cat, ...options }: Options = {},
) =>
  evaluateHighlightSet(BIRTHDAY_HIGHLIGHTS, {
    today,
    cat: { birthDate, birthDatePrecision: "day", ...cat },
    ...options,
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, ...args: Parameters<typeof evaluate>) =>
  evaluate(...args).find((highlight) => highlight.kind === kind);

/** `today` に出るカードの文 */
const textsOf = (...args: Parameters<typeof evaluate>) =>
  evaluate(...args).map(({ text }) => text);

it("生年月日がなければ、何も出さない", () => {
  expect(evaluate(null, "2026-10-12")).toEqual([]);
});

it("年・年月までしかわからない生年月日では、何も出さない", () => {
  for (const birthDatePrecision of ["year", "month"] as const) {
    const cat = { birthDatePrecision };
    // 補った 1 月 1 日と、その 14 日前
    expect(evaluate("2022-01-01", "2026-01-01", { cat })).toEqual([]);
    expect(evaluate("2022-01-01", "2025-12-18", { cat })).toEqual([]);
  }
});

it("生まれた日と、先の日付の生年月日では、何も出さない", () => {
  expect(evaluate("2026-10-12", "2026-10-12")).toEqual([]);
  expect(evaluate("2026-10-13", "2026-10-12")).toEqual([]);
  expect(evaluate("2027-10-12", "2026-10-12")).toEqual([]);
});

it("メモリーへ移した猫には出さない", () => {
  expect(
    evaluate("2022-10-12", "2026-10-12", {
      cat: { memorialDate: "2026-09-01" },
    }),
  ).toEqual([]);
});

describe("誕生日の当日", () => {
  const kind = "birthdayToday";

  it("誕生日の当日だけ、いちばん上に出す", () => {
    expect(find(kind, "2022-10-12", "2026-10-11")).toBe(undefined);
    expect(find(kind, "2022-10-12", "2026-10-12")).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["birthday"],
      recordedAt: new Date("2026-10-12T00:00:00Z"),
      text: "きょうは誕生日です。4歳になりました。",
      chart: null,
      placement: "first",
    });
    expect(find(kind, "2022-10-12", "2026-10-13")).toBe(undefined);
    expect(find(kind, "2025-10-12", "2026-10-12")?.text).toBe(
      "きょうは誕生日です。1歳になりました。",
    );
  });

  it.each(["2024-02-29", "2024-08-31", "2025-01-30", "2025-12-22"])(
    "%s 生まれでは、お祝いと同じ日に、同じ節目を伝える",
    (birthDate) => {
      const birthDay = parseDateOnly(birthDate);
      for (let days = 0; days <= 366 * 5; days++) {
        const today = addDays(birthDay, days);
        const milestone = getBirthdayMilestone(birthDate, today);
        const highlights = evaluate(birthDate, localDateKey(today));
        const textOf = (kind: string) =>
          highlights.find((highlight) => highlight.kind === kind)?.text;

        expect([localDateKey(today), textOf(kind)]).toEqual([
          localDateKey(today),
          milestone?.kind === "yearly"
            ? `きょうは誕生日です。${milestone.years}歳になりました。`
            : undefined,
        ]);
        if (milestone?.kind === "monthly") {
          expect(textOf("birthdayAgeMilestone")).toBe(
            `きょうで生後${milestone.months}ヶ月です。`,
          );
        }
      }
    },
  );
});

describe("誕生日まで", () => {
  const kind = "birthdayUpcoming";

  it("14 日前から前日まで、前の誕生日からの線と一緒に出す", () => {
    expect(find(kind, "2022-10-12", "2026-09-27")).toBe(undefined);
    expect(find(kind, "2022-10-12", "2026-09-28")).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["birthday"],
      recordedAt: new Date("2026-09-28T00:00:00Z"),
      text: "誕生日まで、あと14日です。",
      chart: {
        type: "progress",
        startLabel: "3歳",
        currentLabel: "きょう",
        endLabel: "10月12日 4歳",
        progress: 1 - 14 / 365,
      },
    });
    expect(find(kind, "2022-10-12", "2026-10-11")?.text).toBe(
      "誕生日まで、あと1日です。",
    );
    expect(find(kind, "2022-10-12", "2026-10-12")).toBe(undefined);
  });

  it("はじめての誕生日は、0 歳からの線にする", () => {
    expect(find(kind, "2025-10-12", "2026-10-02")?.chart).toMatchObject({
      startLabel: "0歳",
      endLabel: "10月12日 1歳",
    });
  });

  it("年をまたいでも、次の誕生日までの日数を伝える", () => {
    expect(find(kind, "2022-01-03", "2025-12-22")).toMatchObject({
      text: "誕生日まで、あと12日です。",
      chart: { startLabel: "3歳", endLabel: "1月3日 4歳" },
    });
  });

  it("2 月 29 日生まれでは、うるう年でない年は 2 月 28 日までにする", () => {
    expect(find(kind, "2024-02-29", "2027-02-20")).toMatchObject({
      text: "誕生日まで、あと8日です。",
      chart: { endLabel: "2月28日 3歳" },
    });
    expect(find(kind, "2024-02-29", "2028-02-20")).toMatchObject({
      text: "誕生日まで、あと9日です。",
      chart: { endLabel: "2月29日 4歳" },
    });
  });
});

describe("半年ごと・1 か月ごと", () => {
  const kind = "birthdayAgeMilestone";

  it("1 歳を過ぎたら、半年の日だけに出す", () => {
    expect(find(kind, "2023-04-10", "2026-10-09")).toBe(undefined);
    expect(find(kind, "2023-04-10", "2026-10-10")).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["birthday"],
      recordedAt: new Date("2026-10-10T00:00:00Z"),
      text: "きょうで3歳半です。",
      chart: {
        type: "progress",
        startLabel: "3歳",
        currentLabel: "きょう",
        endLabel: "4歳",
        // 4 月 10 日から 183 日
        progress: 1 - 182 / 365,
      },
    });
    expect(find(kind, "2023-04-10", "2026-10-11")).toBe(undefined);
    expect(find(kind, "2023-04-10", "2026-11-10")).toBe(undefined);
    // 誕生日は、当日のカードだけで伝える
    expect(find(kind, "2023-04-10", "2026-04-10")).toBe(undefined);
    expect(find(kind, "2025-04-10", "2026-10-10")?.text).toBe(
      "きょうで1歳半です。",
    );
  });

  it("1 歳になるまでは、1 か月ごとに出す", () => {
    expect(find(kind, "2026-07-12", "2026-10-12")).toMatchObject({
      text: "きょうで生後3ヶ月です。",
      chart: { startLabel: "0歳", endLabel: "1歳", progress: 1 - 273 / 365 },
    });
    expect(find(kind, "2026-07-12", "2027-01-12")?.text).toBe(
      "きょうで生後6ヶ月です。",
    );
    expect(find(kind, "2026-07-12", "2027-06-12")?.text).toBe(
      "きょうで生後11ヶ月です。",
    );
    expect(find(kind, "2026-07-12", "2027-07-12")).toBe(undefined);
    expect(find(kind, "2026-07-12", "2027-08-12")).toBe(undefined);
  });

  it("同じ日がない月では、月末の日に出す", () => {
    expect(find(kind, "2024-08-31", "2026-02-28")?.text).toBe(
      "きょうで1歳半です。",
    );
    expect(find(kind, "2024-08-31", "2026-03-03")).toBe(undefined);
  });
});

describe("生後 100 日ごと", () => {
  const kind = "birthdayDaysMilestone";

  it("14 日前から当日まで、前の区切りからの線と一緒に出す", () => {
    // 2027 年 1 月 24 日で、生後 1,200 日
    expect(find(kind, "2023-10-12", "2027-01-09")).toBe(undefined);
    expect(find(kind, "2023-10-12", "2027-01-10")).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["birthday"],
      recordedAt: new Date("2027-01-10T00:00:00Z"),
      text: "あと14日で、生後1,200日です。",
      chart: {
        type: "progress",
        startLabel: "1,100日",
        currentLabel: "きょう",
        endLabel: "1,200日",
        progress: 1 - 14 / 100,
      },
    });
    expect(find(kind, "2023-10-12", "2027-01-24")).toMatchObject({
      text: "きょうで、生後1,200日です。",
      chart: { endLabel: "1,200日", progress: 1 },
    });
    expect(find(kind, "2023-10-12", "2027-01-25")).toBe(undefined);
  });

  it("はじめての 100 日は、0 日からの線にする", () => {
    expect(find(kind, "2026-07-14", "2026-10-12")).toMatchObject({
      text: "あと10日で、生後100日です。",
      chart: { startLabel: "0日", endLabel: "100日", progress: 0.9 },
    });
  });

  it("通知の設定がオフなら出さない", () => {
    const settings = { daysMilestone: { isEnabled: false } };
    expect(find(kind, "2023-10-12", "2027-01-24", { settings })).toBe(
      undefined,
    );
  });
});

it("誕生日・半年の通知の設定をオフにしていても、当日と、あと何日かは出す", () => {
  const settings = {
    birthdayYearly: { isEnabled: false },
    birthdayHalfYear: { isEnabled: false },
  };
  expect(textsOf("2022-10-12", "2026-10-12", { settings })).toEqual([
    "きょうは誕生日です。4歳になりました。",
  ]);
  expect(textsOf("2022-10-12", "2026-10-02", { settings })).toEqual([
    "誕生日まで、あと10日です。",
  ]);
  expect(textsOf("2023-04-12", "2026-10-12", { settings })).toEqual([
    "きょうで3歳半です。",
  ]);
});
