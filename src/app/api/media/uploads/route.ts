import { getCloudflareContext } from "@opennextjs/cloudflare";
import { after } from "next/server";
import { getRequestUser } from "@/features/auth/presentation/session";
import { createThumbnails } from "@/features/media/application/thumbnails";
import { MediaUploadError } from "@/features/media/domain/uploadError";
import { toMediaAssetView } from "@/features/media/domain/view";
import {
  deleteStalePendingMediaAssets,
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
 * - `thumbnail`：動画から切り出した 1 場面の画像（動画では必須。画像では使わない）
 *
 * サムネイルは応答を返した後に作る。できるまでは、サムネイルの URL で元の画像を返す。
 *
 * 返した asset ID をフォームの送信時に渡すと、記録の保存と同時に紐付く（`syncRecordMedia`）。
 * 紐付かないまま放置された下書きは、次回以降のアップロード時に削除する
 */
export async function POST(request: Request) {
  const { env } = getCloudflareContext();
  const user = await getRequestUser(request, env.DB);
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
      { cost: mediaUploadCost(file.size), env },
    )
  ) {
    return jsonError(RATE_LIMITED_MESSAGE, 429, rateLimitedHeaders());
  }

  try {
    // 放置された下書きも保存容量に数えるため、容量の判定より先に片付ける
    await deleteStalePendingMediaAssets(new Date(), env).catch((error) => {
      logError("古い下書きの削除に失敗しました", error);
    });
    const asset = await storePendingMediaAsset(
      {
        file,
        thumbnail: thumbnail instanceof Blob ? thumbnail : null,
      },
      user.id,
      env,
    );
    after(() => createThumbnails([asset], env));
    return Response.json({ asset: toMediaAssetView(asset) }, { status: 201 });
  } catch (error) {
    if (error instanceof MediaUploadError) {
      return jsonError(error.message, error.status);
    }
    logError("メディアのアップロードに失敗しました", error);
    return jsonError("アップロードに失敗しました", 500);
  }
}
