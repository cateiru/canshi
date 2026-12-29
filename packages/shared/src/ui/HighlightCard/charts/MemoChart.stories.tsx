import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoChart } from "./MemoChart";
import { inHighlightCard } from "./storyCard";

const meta = {
  title: "ハイライト/MemoChart",
  component: MemoChart,
} satisfies Meta<typeof MemoChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [inHighlightCard("1年前のきょうのメモがあります。", "memo")],
  args: {
    body: "こたつから出てこない。呼ぶと、しっぽだけで返事をする",
    caption: "2025年12月22日・日常",
  },
};

/** 本文は 3 行で省略する */
export const LongBody: Story = {
  decorators: [
    inHighlightCard("はじめてのメモから、2年がたちました。", "memo"),
  ],
  args: {
    body: "うちに来た日。\n\n段ボールの中がいちばん落ち着くみたい。夜になってから少しずつ部屋の中を歩きはじめて、ごはんも完食。トイレの場所もすぐに覚えてくれた。あしたは病院で健康診断をしてもらう予定。",
    caption: "2024年12月22日・日常・おるすばん・病院・はじめて",
  },
};
