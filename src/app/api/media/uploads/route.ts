import { getRequestUser } from "@/features/auth/presentation/session";
import { toMediaAssetView } from "@/features/media/domain/view";
import {
  deleteStalePendingMediaAssets,
  MediaUploadError,
  storePendingMediaAsset,
} from "@/features/media/infrastructure/storage";
import {
  mediaUploadCost,
  RATE_LIMITED_MESSAGE,
} from "@/features/rate-limits/domain/rateLimitPolicy";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { rateLimitedHeaders } from "@/features/rate-limits/presentation/responses";
import { logError } from "@/features/shared/logError";

export const dynamic = "force-dynamic";

function jsonError(
  message: string,
  status: number,
  headers?: Record<string, string>,
) {
  return Response.json({ error: message }, { status, headers });
}

/**
 * フォームでファイルを選んだ時点で呼ぶ、記録に紐付けない下書きのアップロード。
 * multipart/form-data で次のフィールドを受け取る。
 *
 * - `file`：本体（必須）
 * - `thumbnail`：ブラウザ側で縮小したサムネイル候補（動画では切り出したフレーム画像。動画では必須、画像では任意）
 *
 * 返した asset ID をフォームの送信時に渡すと、記録の保存と同時に紐付く（`syncRecordMedia`）。
 * 紐付かないまま放置された下書きは、次回以降のアップロード時に削除する
 */
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) {
    return jsonError("ログインしてください", 401);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("リクエストの形式が正しくありません", 400);
  }

  const file = formData.get("file");
  const thumbnail = formData.get("thumbnail");
  if (!(file instanceof Blob)) {
    return jsonError("ファイルが指定されていません", 400);
  }
  // 保存容量などを短い時間に使い切られないよう、ユーザーごとに、大きさで重みを付けて数える
  if (
    await isRateLimited(
      "media-upload",
      { userId: user.id },
      { cost: mediaUploadCost(file.size) },
    )
  ) {
    return jsonError(RATE_LIMITED_MESSAGE, 429, rateLimitedHeaders());
  }

  try {
    // 放置された下書きも保存容量に数えるため、容量の判定より先に片付ける
    await deleteStalePendingMediaAssets().catch((error) => {
      logError("古い下書きの削除に失敗しました", error);
    });
    const asset = await storePendingMediaAsset(
      {
        file,
        thumbnail: thumbnail instanceof Blob ? thumbnail : null,
      },
      user.id,
    );
    return Response.json({ asset: toMediaAssetView(asset) }, { status: 201 });
  } catch (error) {
    if (error instanceof MediaUploadError) {
      return jsonError(error.message, error.status);
    }
    logError("メディアのアップロードに失敗しました", error);
    return jsonError("アップロードに失敗しました", 500);
  }
}
