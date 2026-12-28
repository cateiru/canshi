import type { Meta, StoryObj } from "@storybook/react-vite";
import { HelpTooltip } from "./HelpTooltip";

const meta = {
  title: "操作/HelpTooltip",
  component: HelpTooltip,
  args: {
    "aria-label": "プリセットのヘルプ",
    label: "「プリセット」とは？",
    href: "#help",
  },
  argTypes: {
    linkComponent: { control: false },
  },
  // 見出しのすぐ右に置く使い方で見せる。上に出る吹き出しが収まるよう、上を空ける
  render: (args) => (
    <div style={{ display: "flex", alignItems: "baseline", paddingTop: 64 }}>
      <span style={{ fontWeight: 700 }}>プリセット</span>
      <HelpTooltip {...args} />
    </div>
  ),
} satisfies Meta<typeof HelpTooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
