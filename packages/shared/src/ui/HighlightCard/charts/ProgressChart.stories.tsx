import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProgressChart } from "./ProgressChart";
import { inHighlightCard } from "./storyCard";

const meta = {
  title: "ハイライト/ProgressChart",
  component: ProgressChart,
} satisfies Meta<typeof ProgressChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    inHighlightCard("前回のシャンプーから、44日たちました。", "shampoo"),
  ],
  args: {
    startLabel: "11月8日",
    currentLabel: "きょう",
    endLabel: "いつも 70日",
    progress: 44 / 70,
  },
};

/** 今の位置の文字が両端の文字と重なるときは、両端の文字を残す */
export const NearEnd: Story = {
  decorators: [inHighlightCard("誕生日まで、あと14日です。", "birthday")],
  args: {
    startLabel: "3歳",
    currentLabel: "きょう",
    endLabel: "10月12日 4歳",
    progress: 351 / 365,
  },
};

export const NearStart: Story = {
  decorators: [
    inHighlightCard("次の通院は1月12日、あと21日です。", "hospital"),
  ],
  args: {
    startLabel: "12月15日",
    currentLabel: "きょう",
    endLabel: "1月12日 10:30",
    progress: 7 / 28,
  },
};

export const Completed: Story = {
  decorators: [inHighlightCard("お迎えから、きょうで100日です。", "adoption")],
  args: {
    startLabel: "9月14日",
    currentLabel: "きょう",
    endLabel: "100日",
    progress: 1,
  },
};
