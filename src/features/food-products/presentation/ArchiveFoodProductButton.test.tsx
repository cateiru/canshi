import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ArchiveFoodProductButton } from "./ArchiveFoodProductButton";
import { RestoreFoodProductButton } from "./RestoreFoodProductButton";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));
const addToast = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "保管庫に移動する" }));
  return screen.getByRole("dialog", { name: "保管庫に移動" });
}

describe("ArchiveFoodProductButton", () => {
  it("どうなるかを確認のうえ保管庫に移す", async () => {
    const action = vi.fn(async () => ({}));
    render(
      <ArchiveFoodProductButton action={action} foodProductName="キトン" />,
    );

    const dialog = openDialog();
    expect(dialog).toHaveTextContent(
      "「キトン」を保管庫に移動しますか？一覧や、ごはんを記録するときの選択肢に表示されなくなります。",
    );
    expect(action).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "移動する" }));

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(action).toHaveBeenCalledTimes(1);
    expect(addToast).toHaveBeenCalledWith({
      title: "「キトン」を保管庫に移動しました",
      color: "success",
    });
  });

  it("移せなかったときは理由を知らせ、一覧を取り直す", async () => {
    const action = vi.fn(async () => ({ error: "移動できません" }));
    render(
      <ArchiveFoodProductButton action={action} foodProductName="キトン" />,
    );

    fireEvent.click(
      within(openDialog()).getByRole("button", { name: "移動する" }),
    );

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "移動できません",
        color: "error",
      }),
    );
    expect(router.refresh).toHaveBeenCalled();
  });

  it("プリセットに使われている商品は、移せない理由だけを表示する", () => {
    const action = vi.fn(async () => ({}));
    render(
      <ArchiveFoodProductButton
        action={action}
        foodProductName="キトン"
        inPresetMessage="この商品を使ったプリセットがあるため保管庫に移動できません"
      />,
    );

    const dialog = openDialog();
    expect(dialog).toHaveTextContent(
      "この商品を使ったプリセットがあるため保管庫に移動できません。先にプリセットを編集して",
    );
    expect(
      within(dialog).queryByRole("button", { name: "移動する" }),
    ).toBeNull();
  });
});

describe("RestoreFoodProductButton", () => {
  it("押すと保管庫から戻し、戻したことを知らせる", async () => {
    const onRestore = vi.fn(async () => true);
    render(
      <RestoreFoodProductButton
        onRestore={onRestore}
        foodProductName="キトン"
      />,
    );

    const button = screen.getByRole("button", {
      name: "「キトン」を保管庫から戻す",
    });
    expect(button).toHaveTextContent("戻す");
    fireEvent.click(button);

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "「キトン」を保管庫から戻しました",
        color: "success",
      }),
    );
    expect(onRestore).toHaveBeenCalledTimes(1);
  });

  it("戻せなかったときは、戻したと知らせない", async () => {
    const onRestore = vi.fn(async () => false);
    render(
      <RestoreFoodProductButton
        onRestore={onRestore}
        foodProductName="キトン"
      />,
    );

    const button = screen.getByRole("button");
    fireEvent.click(button);

    await waitFor(() => expect(onRestore).toHaveBeenCalled());
    await waitFor(() => expect(button).toBeEnabled());
    expect(addToast).not.toHaveBeenCalled();
  });
});
