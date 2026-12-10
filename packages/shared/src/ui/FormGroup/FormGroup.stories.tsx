import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox } from "../Checkbox/Checkbox";
import { FormGroup } from "./FormGroup";

const meta = {
  title: "フォーム/FormGroup",
  component: FormGroup,
  args: {
    legend: "通知を受け取る記録",
    children: (
      <>
        <Checkbox defaultSelected>ごはん</Checkbox>
        <Checkbox>お水</Checkbox>
        <Checkbox>トイレ掃除</Checkbox>
      </>
    ),
  },
  argTypes: {
    legend: { control: "text" },
  },
} satisfies Meta<typeof FormGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithDescription: Story = {
  args: { description: "選んだ記録の予定の時刻に通知します。" },
};

export const WithError: Story = {
  args: { errorMessage: "1 つ以上選んでください" },
};

export const Disabled: Story = {
  args: { isDisabled: true },
};

/** 見出しが折り返すほど長いとき。タブの右の裾が面の右上の角に掛からない */
export const LongLegend: Story = {
  args: {
    legend:
      "選んだ記録の予定の時刻に、この端末とほかの端末の両方へ通知を受け取る記録",
  },
};

/** コントラストを上げたとき。タブと面を 1 つの形として縁取る */
export const HighContrast: Story = {
  args: {
    description: "選んだ記録の予定の時刻に通知します。",
    errorMessage: "1 つ以上選んでください",
  },
  globals: { contrast: "more" },
};
