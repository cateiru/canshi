import type { Meta, StoryObj } from "@storybook/react-vite";
import { ComparisonChart } from "./ComparisonChart";
import { inHighlightCard } from "./storyCard";
import { emphasized, value } from "./storyData";

const meta = {
  title: "ハイライト/ComparisonChart",
  component: ComparisonChart,
} satisfies Meta<typeof ComparisonChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    inHighlightCard("カロリーが、先週より1日16kcal少なめです。", "feeding"),
  ],
  args: {
    groups: [
      {
        title: null,
        bars: [
          emphasized("この7日", 220, "kcal"),
          value("前の7日", 236, "kcal"),
        ],
      },
    ],
    note: "食べた量は58g（前の7日は62g）",
  },
};

export const TwoGroups: Story = {
  decorators: [
    inHighlightCard(
      "食べた量は同じで、カロリーが1日25kcal少なめです。",
      "feeding",
    ),
  ],
  args: {
    groups: [
      {
        title: "カロリー（1日）",
        bars: [
          emphasized("この7日", 195, "kcal"),
          value("前の7日", 220, "kcal"),
        ],
      },
      {
        title: "食べた量（1日）",
        bars: [emphasized("この7日", 58, "g"), value("前の7日", 58, "g")],
      },
    ],
    note: null,
  },
};

export const Zero: Story = {
  decorators: [
    inHighlightCard(
      "「病院」の支出が、先月より123,980円増えました。",
      "expense",
    ),
  ],
  args: {
    groups: [
      {
        title: null,
        bars: [emphasized("12月", 123980, "円"), value("11月", 0, "円")],
      },
    ],
    note: null,
  },
};
