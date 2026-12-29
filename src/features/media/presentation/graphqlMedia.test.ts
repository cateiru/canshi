import { describe, expect, it } from "vitest";
import {
  MEDIA_ASSET_IDS_FIELD,
  MEDIA_FIELD_MARKER,
} from "@/domain/media/formFields";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import {
  submitGraphqlMediaForm,
  toMediaAssetIdsInput,
  toMediaAssetViews,
} from "./graphqlMedia";

describe("toMediaAssetViews", () => {
  it("種類を小文字にし、サムネイルがなければ元のファイルで表示する", () => {
    const asset = {
      id: "asset-1",
      kind: "VIDEO" as const,
      mimeType: "video/mp4",
      url: "/media/asset-1",
      thumbnailUrl: null,
      width: 640,
      height: 480,
    };

    expect(toMediaAssetViews([asset])).toEqual([
      { ...asset, kind: "video", thumbnailUrl: "/media/asset-1" },
    ]);
  });
});

describe("toMediaAssetIdsInput", () => {
  it("すべて外したときは空の配列を、添付欄がないときは undefined（変えない）を返す", () => {
    const formData = new FormData();
    expect(toMediaAssetIdsInput(formData)).toBeUndefined();

    formData.set(MEDIA_FIELD_MARKER, "1");
    expect(toMediaAssetIdsInput(formData)).toEqual([]);

    formData.append(MEDIA_ASSET_IDS_FIELD, "a");
    formData.append(MEDIA_ASSET_IDS_FIELD, "b");
    expect(toMediaAssetIdsInput(formData)).toEqual(["a", "b"]);
  });
});

describe("submitGraphqlMediaForm", () => {
  it("記録は保存できて添付だけ失敗したとき、記録の ID と理由の両方を返す", async () => {
    const state = await submitGraphqlMediaForm(async () => ({
      record: { id: "record-1" },
      mediaError: { message: "記録は保存しましたが、添付を保存できません" },
    }));

    expect(state).toEqual({
      savedRecordId: "record-1",
      formError: "記録は保存しましたが、添付を保存できません",
    });
  });

  it("保存を断られたときは、記録の ID を返さずにエラーを返す", async () => {
    const state = await submitGraphqlMediaForm(async () => {
      throw new GraphqlRequestError("入力を確かめてください", "BAD_REQUEST", {
        memo: ["長すぎます"],
      });
    });

    expect(state).toEqual({ fieldErrors: { memo: ["長すぎます"] } });
  });
});
