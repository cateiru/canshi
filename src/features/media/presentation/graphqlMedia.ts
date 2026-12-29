import { parseMediaAssetIds } from "@/domain/media/formFields";
import type { MediaAssetView } from "@/domain/media/view";
import {
  type GraphqlFormState,
  toGraphqlFormErrors,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import type { MediaAssetFieldsFragment } from "./mediaAsset.generated";
import type { MediaFormState } from "./useMediaFormAction";

/** GraphQL で読んだ写真・動画を、画面の部品が受け取る形にする */
export function toMediaAssetViews(
  media: MediaAssetFieldsFragment[],
): MediaAssetView[] {
  return media.map((asset) => ({
    ...asset,
    kind: fromGraphqlEnum(asset.kind),
    thumbnailUrl: asset.thumbnailUrl ?? asset.url,
  }));
}

/** フォームで選んだ写真・動画を、GraphQL の入力の `mediaAssetIds` にする。添付欄がなければ省略する（変えない） */
export function toMediaAssetIdsInput(formData: FormData): string[] | undefined {
  return parseMediaAssetIds(formData) ?? undefined;
}

/** 写真・動画を持つものの保存の結果（`Save<名前>Payload`） */
type SavedWithMedia = {
  /** 保存したもの */
  record: { id: string };
  /** 本体は保存できて、添付だけを保存できなかったときの理由 */
  mediaError?: { message: string } | null;
};

/**
 * 写真・動画を持つフォームを GraphQL で保存し、`useMediaFormAction` に渡す状態にする。
 * 添付だけ保存できなかったときも `savedRecordId` を返し、次の送信で同じものを二重に作らないようにする
 */
export async function submitGraphqlMediaForm(
  save: () => Promise<SavedWithMedia>,
): Promise<MediaFormState & Pick<GraphqlFormState, "fieldErrors">> {
  try {
    const { record, mediaError } = await save();
    return { savedRecordId: record.id, formError: mediaError?.message };
  } catch (error) {
    return toGraphqlFormErrors(error);
  }
}
