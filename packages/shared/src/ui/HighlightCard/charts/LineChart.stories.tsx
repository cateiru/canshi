import type { Meta, StoryObj } from "@storybook/react-vite";
import { LineChart } from "./LineChart";
import { inHighlightCard } from "./storyCard";
import { points } from "./storyData";

const meta = {
  title: "ハイライト/LineChart",
  component: LineChart,
} satisfies Meta<typeof LineChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [inHighlightCard("この1ヶ月で0.25kg減りました。", "weight")],
  args: {
    lines: [
      {
        title: null,
        points: points({
          "2026-11-22": 4.45,
          "2026-12-02": 4.42,
          "2026-12-22": 4.2,
        }),
        startLabel: "11月22日",
        endLabel: "きょう",
        band: null,
      },
    ],
  },
};

export const WithBand: Story = {
  decorators: [
    inHighlightCard("この3ヶ月は、4.1〜4.2kgのあいだです。", "weight"),
  ],
  args: {
    lines: [
      {
        title: null,
        points: points({
          "2026-10-01": 4.12,
          "2026-11-15": 4.17,
          "2026-12-20": 4.2,
        }),
        startLabel: "10月",
        endLabel: "12月",
        band: { min: 4.1, max: 4.2 },
      },
    ],
  },
};

export const TwoLines: Story = {
  decorators: [
    inHighlightCard(
      "カロリーはほぼ同じで、体重が0.1kg減りました。",
      "feeding",
      "weight",
    ),
  ],
  args: {
    lines: [
      {
        title: "カロリー（1日）",
        points: points(
          {
            "2026-11-22": 220,
            "2026-12-02": 222,
            "2026-12-12": 220,
            "2026-12-22": 220,
          },
          (value) => `${value}kcal`,
        ),
        startLabel: "11月",
        endLabel: "12月",
        band: null,
      },
      {
        title: "体重",
        points: points({
          "2026-11-22": 4.3,
          "2026-12-02": 4.27,
          "2026-12-12": 4.23,
          "2026-12-22": 4.2,
        }),
        startLabel: "11月",
        endLabel: "12月",
        band: null,
      },
    ],
  },
};

/** 急に変わった後でも、線が実際の値の上や下にふくらまない */
export const SteepRise: Story = {
  decorators: [
    inHighlightCard(
      "はじめの週に0.6kg増え、そのあとは同じくらいです。",
      "weight",
    ),
  ],
  args: {
    lines: [
      {
        title: null,
        points: points({
          "2026-06-22": 3.6,
          "2026-06-29": 4.2,
          "2026-12-22": 4.18,
        }),
        startLabel: null,
        endLabel: null,
        band: null,
      },
    ],
  },
};
