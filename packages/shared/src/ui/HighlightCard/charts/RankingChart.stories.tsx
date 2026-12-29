import type { Meta, StoryObj } from "@storybook/react-vite";
import { RankingChart } from "./RankingChart";
import { inHighlightCard } from "./storyCard";
import { emphasized, value } from "./storyData";

const meta = {
  title: "ハイライト/RankingChart",
  component: RankingChart,
} satisfies Meta<typeof RankingChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    inHighlightCard(
      "カロリーがいちばん多いのは「ドライフード チキン味」です。",
      "feeding",
    ),
  ],
  args: {
    items: [
      emphasized("ドライフード チキン味", 198, "kcal"),
      value("ウェットフード まぐろ味", 16, "kcal"),
      value("スープ ささみ味", 6, "kcal"),
    ],
  },
};

/** 名前は 2 行で省略する */
export const LongName: Story = {
  decorators: [
    inHighlightCard("ことしの通院の費用は、113,880円です。", "hospital"),
  ],
  args: {
    items: [
      emphasized(
        "4月18日・混合ワクチンの接種と健康診断、血液検査、尿検査、レントゲン検査、歯の相談、爪切り、耳の掃除",
        105500,
        "円",
      ),
      value("10月5日・下痢の診察", 4400, "円"),
      value("12月15日・涙目の診察", 3980, "円"),
    ],
  },
};
