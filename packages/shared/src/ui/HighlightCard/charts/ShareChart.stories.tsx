import type { Meta, StoryObj } from "@storybook/react-vite";
import { ShareChart } from "./ShareChart";
import { inHighlightCard } from "./storyCard";
import { emphasized, value } from "./storyData";

const meta = {
  title: "ハイライト/ShareChart",
  component: ShareChart,
} satisfies Meta<typeof ShareChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    inHighlightCard("カロリーの9割が、ドライフードです。", "feeding"),
  ],
  args: {
    segments: [
      emphasized("ドライ", 90, "%"),
      value("ウェット", 7, "%"),
      value("スープ", 3, "%"),
    ],
  },
};

export const TwoEmphasized: Story = {
  decorators: [
    inHighlightCard("「柔らかい」「液体」が、3回続きました。", "poop"),
  ],
  args: {
    segments: [
      value("ふつう", 6, "回"),
      emphasized("柔らかい", 2, "回"),
      emphasized("液体", 1, "回"),
    ],
  },
};

/** 色は自由に入力できるため、長い名前もある */
export const LongLabels: Story = {
  decorators: [
    inHighlightCard("いつもと違う色の記録が、3回ありました。", "poop"),
  ],
  args: {
    segments: [
      value("いつもの茶色（ごはんを変えてからは、少しだけ明るめ）", 21, "回"),
      emphasized(
        "赤みがかったこげ茶で、表面にだけ黒っぽいところがまだらにある",
        2,
        "回",
      ),
      emphasized("黒", 1, "回"),
    ],
  },
};

/** とても小さい割合も、あることがわかる太さで描く。0 のものは内訳にだけ出す */
export const TinyAndZero: Story = {
  decorators: [
    inHighlightCard("いつもと違う色の記録が、1回ありました。", "poop"),
  ],
  args: {
    segments: [
      value("茶色", 370, "回"),
      emphasized("黒", 1, "回"),
      value("赤", 0, "回"),
    ],
  },
};
