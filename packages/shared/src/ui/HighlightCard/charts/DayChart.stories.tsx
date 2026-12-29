import type { Meta, StoryObj } from "@storybook/react-vite";
import { DayChart } from "./DayChart";
import { inHighlightCard } from "./storyCard";
import { days } from "./storyData";

const meta = {
  title: "ハイライト/DayChart",
  component: DayChart,
} satisfies Meta<typeof DayChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    inHighlightCard("血が混じったうんちが、この30日で1回ありました。", "poop"),
  ],
  args: {
    days: days("2026-11-23", 30, (index) => index === 21),
    startLabel: "11月23日",
    endLabel: "きょう",
    markedLabel: "12月14日",
  },
};

export const WithoutMarkedLabel: Story = {
  decorators: [
    inHighlightCard("毛玉が、この30日で3回ありました。", "brushing"),
  ],
  args: {
    days: days("2026-11-23", 30, (index) => [8, 17, 24].includes(index)),
    startLabel: "11月23日",
    endLabel: "きょう",
    markedLabel: null,
  },
};

/** 印の日付と両端の日付が重なるときは、印の日付を残す */
export const MarkedNearEdge: Story = {
  decorators: [
    inHighlightCard("異物が混じった嘔吐が、この30日で1回ありました。", "vomit"),
  ],
  args: {
    days: days("2026-11-23", 30, (index) => index === 1),
    startLabel: "11月23日",
    endLabel: "きょう",
    markedLabel: "11月24日",
  },
};

export const Period: Story = {
  decorators: [inHighlightCard("「下痢」は、6日で解消しました。", "symptom")],
  args: {
    days: days("2026-10-01", 14, (index) => index >= 3 && index <= 9),
    startLabel: "10月1日",
    endLabel: "10月14日",
    markedLabel: "10月4日から10日",
  },
};

/** 最後の日まで続いているときは、始まった日に日付を置く */
export const Continuing: Story = {
  decorators: [
    inHighlightCard("「涙目」が、継続中のまま12日たちました。", "symptom"),
  ],
  args: {
    days: days("2026-11-23", 30, (index) => index >= 17),
    startLabel: "11月23日",
    endLabel: "きょう",
    markedLabel: "12月10日から",
  },
};

/** 50 日を超えると、10 日ずつを 1 本にまとめる */
export const HundredDays: Story = {
  decorators: [inHighlightCard("100日続けて、記録しています。", "streak")],
  args: {
    days: days("2026-09-14", 100, () => true),
    startLabel: "9月14日",
    endLabel: "きょう",
    markedLabel: null,
  },
};

export const OneYear: Story = {
  decorators: [inHighlightCard("365日続けて、記録しています。", "streak")],
  args: {
    days: days("2025-12-23", 365, () => true),
    startLabel: "2025年12月23日",
    endLabel: "きょう",
    markedLabel: null,
  },
};
