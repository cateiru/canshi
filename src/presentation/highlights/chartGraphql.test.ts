// @vitest-environment node
import { expect, it } from "vitest";
import type { User } from "@/db/schema";
import type { HighlightChart } from "@/domain/highlights/charts";
import { createGraphqlBuilder } from "@/presentation/graphql/builder";
import { executeGraphql } from "@/testing/graphql/executeGraphql";
import { defineHighlightChartUnion } from "./chartGraphql";
import { HighlightChartFieldsFragmentDoc } from "./highlights.generated";

const value = {
  label: "今回",
  value: 82,
  valueText: "82日",
  isEmphasized: true,
};
const days = [{ date: "2026-12-22", isMarked: true }];

/** グラフの種類ごとの見本。種類を足して見本を忘れると、型のエラーになる */
const SAMPLES: { [Type in HighlightChart["type"]]: HighlightChart } = {
  comparison: {
    type: "comparison",
    groups: [{ title: "カロリー（1日）", bars: [value] }],
    note: "食べた量は58g",
  },
  column: {
    type: "column",
    columns: [
      value,
      { label: "12月", value: null, valueText: null, isEmphasized: false },
    ],
    average: 70.5,
    note: null,
  },
  day: {
    type: "day",
    days,
    startLabel: "11月23日",
    endLabel: "きょう",
    markedLabel: null,
  },
  share: { type: "share", segments: [value] },
  weekday: { type: "weekday", days, mark: "check" },
  count: { type: "count", filledCount: 13, outlinedCount: 1, note: "塗りは…" },
  progress: {
    type: "progress",
    startLabel: "11月8日",
    currentLabel: "きょう",
    endLabel: "いつも 70日",
    progress: 0.5,
  },
  time: { type: "time", times: ["07:10", "19:00"] },
  list: {
    type: "list",
    items: [{ label: "給水器", valueText: "3日前", isEmphasized: true }],
  },
  ranking: { type: "ranking", items: [value] },
  line: {
    type: "line",
    lines: [
      {
        title: null,
        points: [{ date: "2026-12-22", value: 4.2, valueText: "4.20" }],
        startLabel: "10月",
        endLabel: null,
        band: { min: 4.1, max: 4.2 },
      },
    ],
  },
  bcs: { type: "bcs", score: 4, previousScore: 3, note: "塗りが今回（4）" },
  memo: { type: "memo", body: "本文", caption: "2025年12月22日・日常" },
};

it("どの種類のグラフも、画面が使うフラグメントで、すべての項目を読める", async () => {
  const builder = createGraphqlBuilder();
  const type = defineHighlightChartUnion(builder);
  const samples = Object.values(SAMPLES);
  builder.queryField("charts", (t) =>
    t.field({ type: [type], resolve: () => samples }),
  );
  builder.mutationField("unused", (t) => t.boolean({ resolve: () => true }));

  const { data, errors } = await executeGraphql(
    {} as User,
    `{ charts { ...HighlightChartFields } } ${HighlightChartFieldsFragmentDoc}`,
    {},
    { schema: builder.toSchema() },
  );

  expect(errors).toBe(undefined);
  expect(data.charts).toEqual(
    samples.map(({ type, ...fields }) => ({
      ...fields,
      __typename: `Highlight${type.charAt(0).toUpperCase()}${type.slice(1)}Chart`,
      // enum の値だけは、GraphQL では大文字になる
      ...(type === "weekday" && { mark: "CHECK" }),
    })),
  );
});
