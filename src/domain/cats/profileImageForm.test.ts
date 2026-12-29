import { describe, expect, it } from "vitest";
import {
  PROFILE_IMAGE_ACTION_FIELD,
  PROFILE_IMAGE_ASSET_ID_FIELD,
  readProfileImageId,
} from "./profileImageForm";

function formDataOf(fields: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    formData.set(name, value);
  }
  return formData;
}

describe("readProfileImageId", () => {
  it("フィールドがなければ変更しない", () => {
    expect(readProfileImageId(new FormData())).toBeUndefined();
  });

  it("set では asset ID を取り出す", () => {
    expect(
      readProfileImageId(
        formDataOf({
          [PROFILE_IMAGE_ACTION_FIELD]: "set",
          [PROFILE_IMAGE_ASSET_ID_FIELD]: "asset-1",
        }),
      ),
    ).toBe("asset-1");
  });

  it("set でも asset ID がない・不正なら変更しない", () => {
    expect(
      readProfileImageId(formDataOf({ [PROFILE_IMAGE_ACTION_FIELD]: "set" })),
    ).toBeUndefined();
    expect(
      readProfileImageId(
        formDataOf({
          [PROFILE_IMAGE_ACTION_FIELD]: "set",
          [PROFILE_IMAGE_ASSET_ID_FIELD]: "../asset",
        }),
      ),
    ).toBeUndefined();
  });

  it("remove なら null にする", () => {
    expect(
      readProfileImageId(
        formDataOf({ [PROFILE_IMAGE_ACTION_FIELD]: "remove" }),
      ),
    ).toBeNull();
  });

  it("不明な値は変更しない", () => {
    expect(
      readProfileImageId(
        formDataOf({ [PROFILE_IMAGE_ACTION_FIELD]: "unknown" }),
      ),
    ).toBeUndefined();
  });
});
