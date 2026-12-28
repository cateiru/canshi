import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../Button/Button";
import { ButtonLink } from "../Button/ButtonLink";
import { ErrorView } from "./ErrorView";

const meta = {
  title: "表示/ErrorView",
  component: ErrorView,
  argTypes: {
    code: { control: "inline-radio", options: ["404", "500"] },
    description: { control: false },
    actions: { control: false },
  },
} satisfies Meta<typeof ErrorView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** メインアプリ・LP の 404 のページ */
export const NotFound: Story = {
  args: {
    code: "404",
    title: "ページが見つかりません",
    description:
      "URL が間違っているか、ページが移動・削除された可能性があります。",
    actions: (
      <ButtonLink href="#top" variant="primary">
        トップページへ戻る
      </ButtonLink>
    ),
  },
};

/** メインアプリの予期しないエラーのページ。問い合わせに使うエラー ID も出す */
export const ServerError: Story = {
  args: {
    code: "500",
    title: "エラーが発生しました",
    description: (
      <>
        ページを表示できませんでした。
        <br />
        時間をおいて、もう一度お試しください。
      </>
    ),
    errorId: "1234567890",
    actions: (
      <>
        <Button variant="primary">もう一度読み込む</Button>
        <ButtonLink href="#top" variant="secondary">
          トップページへ戻る
        </ButtonLink>
      </>
    ),
  },
};
