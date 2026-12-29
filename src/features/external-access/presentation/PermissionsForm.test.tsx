import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  PERMISSION_RECORD_TYPES,
  type PermissionTree,
} from "@/domain/external-access/permissionRules";
import { PermissionsForm } from "./PermissionsForm";
import type { AccessPermissionsInput } from "./permissionTree";

vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast: vi.fn(),
}));

const tree: PermissionTree = {
  households: [
    {
      id: "house-1",
      name: "家1",
      checked: true,
      operations: [],
      cats: [
        {
          id: "cat-1",
          name: "たま",
          memorial: false,
          checked: true,
          checkedRecordTypes: [...PERMISSION_RECORD_TYPES],
          writableRecordTypes: [],
        },
      ],
    },
  ],
  catalogOperations: null,
};

describe("PermissionsForm", () => {
  // React は action で送ったフォームを送信後に reset し、react-aria の Checkbox は reset で
  // マウント時の値に戻そうとする。保存した後も、選んだチェックのままにする（Issue #527）
  it("保存した後も、選んだチェックの状態のまま表示する", async () => {
    const save = vi.fn(async (_permissions: AccessPermissionsInput) => {});
    render(<PermissionsForm save={save} tree={tree} subject="このアプリ" />);
    const write = screen.getByRole("checkbox", { name: "家1の記録を書く" });
    expect(write).not.toBeChecked();

    fireEvent.click(write);
    expect(write).toBeChecked();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "保存する" }));
    });
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const [cat] = save.mock.calls[0][0].households[0].cats;
    expect(cat.writableRecordTypes).toHaveLength(
      PERMISSION_RECORD_TYPES.length,
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "保存する" })).toBeEnabled(),
    );
    expect(write).toBeChecked();
  });
});
