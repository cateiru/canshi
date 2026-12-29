import type { Meta, StoryObj } from "@storybook/react-vite";
import { inHighlightCard } from "./storyCard";
import { days } from "./storyData";
import { WeekdayChart } from "./WeekdayChart";

const meta = {
  title: "ハイライト/WeekdayChart",
  component: WeekdayChart,
} satisfies Meta<typeof WeekdayChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Fill: Story = {
  decorators: [inHighlightCard("この7日で3回ありました。", "vomit")],
  args: {
    days: days("2026-12-16", 7, (index) => [1, 4, 6].includes(index)),
    mark: "fill",
  },
};

export const Check: Story = {
  decorators: [
    inHighlightCard("この7日で2回ブラッシングしました。", "brushing"),
  ],
  args: {
    days: days("2026-12-16", 7, (index) => [1, 4].includes(index)),
    mark: "check",
  },
};

export const Cross: Story = {
  decorators: [
    inHighlightCard(
      "「飲ませられなかった」が、この7日で2回ありました。",
      "medication",
    ),
  ],
  args: {
    days: days("2026-12-16", 7, (index) => [2, 5].includes(index)),
    mark: "cross",
  },
};
