import type { Meta, StoryObj } from "@storybook/react-vite";
import { ColumnChart } from "./ColumnChart";
import { inHighlightCard } from "./storyCard";
import { columns, months } from "./storyData";

const meta = {
  title: "ハイライト/ColumnChart",
  component: ColumnChart,
} satisfies Meta<typeof ColumnChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithAverage: Story = {
  decorators: [
    inHighlightCard(
      "きのうのカロリーは144kcalで、いつもより76kcal少なめでした。",
      "feeding",
    ),
  ],
  args: {
    columns: columns(
      { 火: 221, 水: 226, 木: 215, 金: 219, 土: 214, 日: 220, 月: 144 },
      "月",
    ),
    average: 219,
    note: "食べた量は38g（いつもは58g）",
  },
};

export const WithoutAverage: Story = {
  decorators: [
    inHighlightCard("カロリーが、3週続けて減っています。", "feeding"),
  ],
  args: {
    columns: columns(
      { "3週前": 246, "2週前": 238, 先週: 229, 今週: 220 },
      "今週",
      "kcal",
    ),
    average: null,
    note: null,
  },
};

/** 棒が多いときはラベルを間引く。0 は細い線にし、記録のない null（12 月）は何も描かない */
export const ZeroAndNull: Story = {
  decorators: [inHighlightCard("ことしは3回シャンプーしました。", "shampoo")],
  args: {
    columns: columns(
      months([0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1, null]),
      "11月",
      "回",
    ),
    average: null,
    note: null,
  },
};

/** 端の棒の値は、はみ出さないよう内側に寄せる */
export const LongValueAtEdge: Story = {
  decorators: [
    inHighlightCard("この1年は、1月の支出がいちばん多めでした。", "expense"),
  ],
  args: {
    columns: columns(
      months([
        124000, 6200, 8100, 10400, 5400, 6000, 4700, 6300, 7300, 8300, 6200,
        3980,
      ]),
      "1月",
      "円",
    ),
    average: null,
    note: null,
  },
};

/** 値が平均の点線と重なるときは、値の下に地の色を敷く */
export const ValueOverAverage: Story = {
  decorators: [inHighlightCard("残した量は、1日平均3gです。", "feeding")],
  args: {
    columns: columns({ 火: 3, 水: 0, 木: 2, 金: 4, 土: 6, 日: 5, 月: 1 }, "月"),
    average: 3,
    note: null,
  },
};
