import type { Meta, StoryObj } from "@storybook/react-vite";
import { inHighlightCard } from "./storyCard";
import { TimeChart } from "./TimeChart";

const meta = {
  title: "ハイライト/TimeChart",
  component: TimeChart,
} satisfies Meta<typeof TimeChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    inHighlightCard("朝7時ごろと、夜7時ごろに食べています。", "feeding"),
  ],
  args: { times: ["06:50", "07:00", "07:10", "18:55", "19:00", "19:05"] },
};

export const AroundMidnight: Story = {
  decorators: [inHighlightCard("夜11時から1時ごろが多めです。", "poop")],
  args: { times: ["00:00", "00:40", "09:15", "23:10", "23:59"] },
};
