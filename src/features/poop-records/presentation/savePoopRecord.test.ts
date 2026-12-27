import { expect, it, vi } from "vitest";
import {
  MEDIA_ASSET_IDS_FIELD,
  MEDIA_FIELD_MARKER,
} from "@/features/media/domain/formFields";
import { savePoopRecord } from "./savePoopRecord";

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({
    occurredDate: "2026-12-27",
    occurredTime: "08:00",
    consistency: "soft",
    amount: "",
    color: "",
    appetiteNote: "",
    energyNote: "",
    memo: "",
    [MEDIA_FIELD_MARKER]: "1",
    ...values,
  })) {
    data.set(name, value);
  }
  return data;
}

it("空にした項目は null で、写真は選んだものの ID で送る", async () => {
  const save = vi.fn(async () => ({
    record: { id: "record-1" },
    mediaError: null,
  }));

  const state = await savePoopRecord(
    formData({
      amount: "多め",
      hasBlood: "on",
      [MEDIA_ASSET_IDS_FIELD]: "asset-1",
    }),
    save,
  );

  expect(save).toHaveBeenCalledWith({
    occurredDate: "2026-12-27",
    occurredTime: "08:00",
    consistency: "SOFT",
    amount: "多め",
    color: null,
    hasBlood: true,
    hasForeignObject: false,
    appetiteNote: null,
    energyNote: null,
    memo: null,
    mediaAssetIds: ["asset-1"],
  });
  expect(state).toEqual({ savedRecordId: "record-1", formError: undefined });
});

it("正しくない値は送らず、項目ごとのエラーを返す", async () => {
  const save = vi.fn();

  const state = await savePoopRecord(
    formData({ amount: "あ".repeat(51) }),
    save,
  );

  expect(save).not.toHaveBeenCalled();
  expect(state.fieldErrors).toEqual({
    amount: ["量は50文字以内で入力してください"],
  });
});
