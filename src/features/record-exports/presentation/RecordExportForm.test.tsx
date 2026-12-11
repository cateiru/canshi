import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addToast } from "@/components/ui";
import { RECORD_EXPORT_TYPES } from "../domain/recordExport";
import type { RecordExportFormState } from "./actions";
import { RecordExportForm } from "./RecordExportForm";

vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast: vi.fn(),
}));

function recordTypeCheckboxes() {
  return screen
    .getAllByRole("checkbox")
    .filter((checkbox) => checkbox.getAttribute("name") === "recordTypes");
}

describe("RecordExportForm", () => {
  afterEach(() => {
    vi.mocked(addToast).mockClear();
  });

  it("はじめはすべての記録を選び、写真・動画は含めない", () => {
    render(<RecordExportForm action={vi.fn()} isRunning={false} />);

    expect(recordTypeCheckboxes()).toHaveLength(RECORD_EXPORT_TYPES.length);
    for (const checkbox of recordTypeCheckboxes()) {
      expect(checkbox).toBeChecked();
    }
    expect(
      screen.getByRole("checkbox", { name: "写真・動画を含める" }),
    ).not.toBeChecked();
    expect(screen.getByRole("button", { name: "出力する" })).toBeEnabled();
  });

  it("すべて外すと出力できず、すべて選ぶで戻せる", () => {
    render(<RecordExportForm action={vi.fn()} isRunning={false} />);

    fireEvent.click(screen.getByRole("button", { name: "すべて外す" }));
    for (const checkbox of recordTypeCheckboxes()) {
      expect(checkbox).not.toBeChecked();
    }
    expect(screen.getByRole("button", { name: "出力する" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "すべて選ぶ" }));
    for (const checkbox of recordTypeCheckboxes()) {
      expect(checkbox).toBeChecked();
    }
  });

  it("出力を依頼できたら、ボタンの下ではなくトーストで知らせる", async () => {
    const message =
      "出力を始めました。完了すると、下の一覧からダウンロードできます。";
    const action = vi.fn(
      async (
        _state: RecordExportFormState,
        _formData: FormData,
      ): Promise<RecordExportFormState> => ({ message }),
    );
    render(<RecordExportForm action={action} isRunning={false} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "出力する" }));
    });

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: message,
        color: "success",
      }),
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it("処理中の出力があるときは、新しく出力できない", () => {
    render(<RecordExportForm action={vi.fn()} isRunning />);

    expect(screen.getByRole("button", { name: "出力中..." })).toBeDisabled();
  });
});
