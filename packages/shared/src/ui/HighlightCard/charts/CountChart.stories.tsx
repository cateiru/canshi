import type { Meta, StoryObj } from "@storybook/react-vite";
import { CountChart } from "./CountChart";
import { inHighlightCard } from "./storyCard";

const meta = {
  title: "ハイライト/CountChart",
  component: CountChart,
} satisfies Meta<typeof CountChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    inHighlightCard("14回のうち13回が、ごはんの時間どおりでした。", "feeding"),
  ],
  args: {
    filledCount: 13,
    outlinedCount: 1,
    note: "塗りは時間どおり 13回、枠はそれ以外 1回",
  },
};

export const Wrapped: Story = {
  decorators: [
    inHighlightCard("「整腸剤」を14日間、最後まであげました。", "medication"),
  ],
  args: { filledCount: 28, outlinedCount: 0, note: "あげた 28回" },
};
