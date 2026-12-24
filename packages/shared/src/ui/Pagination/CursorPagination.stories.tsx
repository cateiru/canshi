import type { Meta, StoryObj } from "@storybook/react-vite";
import { CursorPagination } from "./CursorPagination";

const meta = {
  title: "ナビゲーション/CursorPagination",
  component: CursorPagination,
  args: {
    previousHref: "#previous",
    nextHref: "#next",
  },
  argTypes: {
    linkComponent: { control: false },
  },
} satisfies Meta<typeof CursorPagination>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FirstPage: Story = {
  args: { previousHref: undefined },
};

export const LastPage: Story = {
  args: { nextHref: undefined },
};
