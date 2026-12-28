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
    const onArchive = vi.fn(async () => true);
    render(
      <ArchiveFoodProductButton
        onArchive={onArchive}
        foodProductName="キトン"
      />,
    );

    const dialog = openDialog();
    expect(dialog).toHaveTextContent(
      "「キトン」を保管庫に移動しますか？一覧や、ごはんを記録するときの選択肢に表示されなくなります。",
    );
    expect(onArchive).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "移動する" }));

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "「キトン」を保管庫に移動しました",
        color: "success",
      }),
    );
    expect(onArchive).toHaveBeenCalledTimes(1);
  });

  it("移せなかったときは、移したと知らせずにダイアログを閉じる", async () => {
    render(
      <ArchiveFoodProductButton
        onArchive={async () => false}
        foodProductName="キトン"
      />,
    );

    fireEvent.click(
      within(openDialog()).getByRole("button", { name: "移動する" }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(addToast).not.toHaveBeenCalled();
  });

  it("プリセットに使われている商品は、移せない理由だけを表示する", () => {
    render(
      <ArchiveFoodProductButton
        onArchive={async () => true}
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
