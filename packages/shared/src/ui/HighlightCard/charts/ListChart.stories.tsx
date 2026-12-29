import type { Meta, StoryObj } from "@storybook/react-vite";
import { ListChart } from "./ListChart";
import { inHighlightCard } from "./storyCard";

const meta = {
  title: "ハイライト/ListChart",
  component: ListChart,
} satisfies Meta<typeof ListChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    inHighlightCard(
      "通院のあと、嘔吐の記録はありません。",
      "hospital",
      "vomit",
    ),
  ],
  args: {
    items: [
      { label: "通院の前の14日", valueText: "3回", isEmphasized: false },
      { label: "通院のあとの14日", valueText: "0回", isEmphasized: true },
    ],
  },
};

/** 名前は 2 行で省略する */
export const LongName: Story = {
  decorators: [
    inHighlightCard(
      "「給水器」の掃除が、予定日を3日過ぎています。",
      "cleaning",
    ),
  ],
  args: {
    items: [
      { label: "給水器", valueText: "3日前", isEmphasized: true },
      { label: "猫砂", valueText: "あと1日", isEmphasized: false },
      {
        label:
          "リビングの窓ぎわに置いている、いちばん大きなキャットタワーのハンモックとクッション",
        valueText: "あと3日",
        isEmphasized: false,
      },
    ],
  },
};
