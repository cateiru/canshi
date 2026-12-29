import type { Meta, StoryObj } from "@storybook/react-vite";
import { BcsChart } from "./BcsChart";
import { inHighlightCard } from "./storyCard";

const meta = {
  title: "ハイライト/BcsChart",
  component: BcsChart,
} satisfies Meta<typeof BcsChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    inHighlightCard(
      "BCSが、3（理想体重）から4（やや肥満）になりました。",
      "weight",
    ),
  ],
  args: {
    score: 4,
    previousScore: 3,
    note: "点線が前回（3）、塗りが今回（4）",
  },
};

export const WithoutPrevious: Story = {
  decorators: [
    inHighlightCard("BCSは、この半年ずっと3（理想体重）です。", "weight"),
  ],
  args: { score: 3, previousScore: null, note: "塗りが、この半年の記録" },
};
