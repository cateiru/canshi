import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RecordExportList } from "./RecordExportList";
import type { RecordExportFieldsFragment } from "./recordExports.generated";

const deleteRecordExport = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/features/graphql/presentation/client/useGraphqlDelete", () => ({
  useGraphqlDelete: () => deleteRecordExport,
}));
vi.mock("@/features/navigation/router", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

function item(
  id: string,
  values: Partial<RecordExportFieldsFragment>,
): RecordExportFieldsFragment {
  return {
    id,
    recordTypes: ["POOP", "HOSPITAL_VISIT"],
    includeMedia: false,
    status: "COMPLETED",
    failureReason: null,
    sizeBytes: null,
    downloadUrl: null,
    requestedAt: "2026-11-22T05:30:00.000Z",
    requestedByName: "家族",
    ...values,
  };
}

function renderList(...recordExports: RecordExportFieldsFragment[]) {
  render(
    <RecordExportList
      householdId="home"
      recordExports={recordExports}
      reload={async () => {}}
    />,
  );
}

describe("RecordExportList", () => {
  it("完了した出力は、記録の種類・大きさを表示し、ダウンロードと削除ができる", async () => {
    renderList(
      item("done", {
        includeMedia: true,
        sizeBytes: 2048,
        downloadUrl: "/zip",
      }),
    );

    const card = screen.getByRole("article", {
      name: "2026/11/22 14:30に依頼した出力",
    });
    expect(card).toHaveTextContent("完了");
    expect(card).toHaveTextContent("うんち記録・通院記録");
    expect(card).toHaveTextContent("写真・動画含める");
    expect(card).toHaveTextContent("依頼した人家族");
    expect(card).toHaveTextContent("大きさ2 KB");
    const download = within(card).getByRole("link", { name: "ダウンロード" });
    expect(download).toHaveAttribute("href", "/zip");
    expect(download).toHaveAttribute("download");

    fireEvent.click(
      within(card).getByRole("button", {
        name: "2026/11/22 14:30に依頼した出力を削除する",
      }),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "削除する" }));
    });
    expect(deleteRecordExport).toHaveBeenCalledWith({
      householdId: "home",
      id: "done",
    });
  });

  it("処理中の出力は、ダウンロードも削除もできない", () => {
    renderList(item("running", { status: "RUNNING" }));

    expect(screen.getByRole("article")).toHaveTextContent("処理中");
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("失敗した出力は、理由を表示し、削除だけできる", () => {
    renderList(
      item("large", { status: "FAILED", failureReason: "TOO_LARGE" }),
      item("error", { status: "FAILED", failureReason: "ERROR" }),
    );

    const [large, error] = screen.getAllByRole("article");
    expect(large).toHaveTextContent("失敗");
    expect(large).toHaveTextContent("写真・動画を含めずに出力するか");
    expect(error).toHaveTextContent("時間をおいてもう一度お試しください");
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });
});
