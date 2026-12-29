import type { Page } from "@playwright/test";
import type { HighlightCardFieldsFragment } from "../../src/presentation/highlights/highlights.generated";

/** 画面のキャッシュが読めるよう、入れ子の中まで GraphQL の型の名前を付けたもの */
type WithTypename<T> = T extends readonly (infer Item)[]
  ? WithTypename<Item>[]
  : T extends object
    ? { [K in keyof T]: WithTypename<T[K]> } & { __typename: string }
    : T;

type Highlight = WithTypename<HighlightCardFieldsFragment>;

const bar = (
  label: string,
  value: number,
  unit: string,
  isEmphasized = false,
) => ({
  __typename: "HighlightChartValue",
  label,
  value,
  valueText: `${value}${unit}`,
  isEmphasized,
});

const listItem = (label: string, valueText: string, isEmphasized = false) => ({
  __typename: "HighlightListItem",
  label,
  valueText,
  isEmphasized,
});

/**
 * 猫ごとの、撮影に使うハイライト。サーバーが返す順（見せたい順）に並べる。すべてを見るページに 4 つのまとまりと、
 * 移る先のないカード・グラフのないカード・2 つの記録をまたぐカードが並ぶようにする。ほかの猫では空にする
 */
const HIGHLIGHTS: Record<string, Highlight[]> = {
  "vrt-cat-populated": [
    {
      __typename: "Highlight",
      kind: "vrtCleaningOverdue",
      group: "ATTENTION",
      recordTypes: ["CLEANING"],
      text: "「給水器」の掃除が、予定日を3日過ぎています。",
      chart: {
        __typename: "HighlightListChart",
        items: [
          listItem("給水器", "3日前", true),
          listItem("猫砂", "あと1日"),
          listItem("おしっこシート", "あと3日"),
        ],
      },
    },
    {
      __typename: "Highlight",
      kind: "vrtShampooIntervalExceeded",
      group: "DIFFERENCE",
      recordTypes: ["SHAMPOO"],
      text: "前回から82日。いつもの間隔より12日長めです。",
      chart: {
        __typename: "HighlightComparisonChart",
        groups: [
          {
            __typename: "HighlightComparisonGroup",
            title: null,
            bars: [bar("今回", 82, "日", true), bar("ふだん", 70, "日")],
          },
        ],
        note: null,
      },
    },
    {
      __typename: "Highlight",
      kind: "vrtMedicationSymptom",
      group: "DIFFERENCE",
      recordTypes: ["MEDICATION_DOSE", "SYMPTOM"],
      text: "「目薬」を始めて5日目に、「涙目」が「改善」になりました。",
      chart: null,
    },
    {
      __typename: "Highlight",
      kind: "vrtBirthdaySoon",
      group: "MILESTONE",
      recordTypes: ["BIRTHDAY"],
      text: "誕生日まで、あと14日です。",
      chart: {
        __typename: "HighlightProgressChart",
        startLabel: "3歳",
        currentLabel: "きょう",
        endLabel: "10月6日 4歳",
        progress: 0.96,
      },
    },
    {
      __typename: "Highlight",
      kind: "vrtShampooYearCount",
      group: "HABIT",
      recordTypes: ["SHAMPOO"],
      text: "ことしは3回シャンプーしました。",
      chart: {
        __typename: "HighlightColumnChart",
        columns: [0, 1, 0, 0, 1, 0, 1, 0, 0, null, null, null].map(
          (value, index) => ({
            __typename: "HighlightColumn",
            label: `${index + 1}月`,
            value,
            valueText: value === null ? null : `${value}回`,
            isEmphasized: index === 6,
          }),
        ),
        average: null,
        note: null,
      },
    },
  ],
};

/**
 * サーバーが返すハイライトを、固定のものに差し替える。ハイライトは、記録とサーバーの「きょう」から求めるため、
 * ブラウザの日時を固定しても、撮る日によって文と枚数が変わる
 */
export async function fixHighlights(page: Page) {
  await page.route("**/api/app/graphql", async (route) => {
    const { query, variables } = route.request().postDataJSON();
    if (!/\bhighlights\b/.test(query)) {
      return route.fallback();
    }
    const response = await route.fetch();
    const body = await response.json();
    const cat = body.data?.cat;
    if (cat) {
      cat.highlights = (HIGHLIGHTS[cat.id] ?? []).slice(0, variables.first);
    }
    await route.fulfill({ response, json: body });
  });
}
