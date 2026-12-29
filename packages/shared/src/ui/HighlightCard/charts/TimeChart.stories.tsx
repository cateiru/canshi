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

/** 2 週間分の記録。同じころの点が何重にも重なる */
export const Crowded: Story = {
  decorators: [
    inHighlightCard("朝7時半ごろと、夜7時ごろに食べています。", "feeding"),
  ],
  args: {
    times: [
      "06:58",
      "07:05",
      "07:12",
      "07:20",
      "07:26",
      "07:31",
      "07:33",
      "07:40",
      "08:10",
      "12:25",
      "17:30",
      "18:05",
      "18:20",
      "18:31",
      "18:44",
      "18:52",
      "19:00",
      "19:06",
      "19:15",
      "20:00",
    ],
  },
};

export const AroundMidnight: Story = {
  decorators: [inHighlightCard("夜11時から1時ごろが多めです。", "poop")],
  args: { times: ["00:00", "00:40", "09:15", "23:10", "23:59"] },
};
