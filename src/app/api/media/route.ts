import { getCloudflareContext } from "@opennextjs/cloudflare";
import { after } from "next/server";
import { isDevPagesEnabled } from "@/features/auth/infrastructure/developmentLogin";
import { getRequestUser } from "@/features/auth/presentation/session";
import { canAttachToMediaRecordOwner } from "@/features/media/application/access";
import { createThumbnails } from "@/features/media/application/thumbnails";
import {
  DEV_MEDIA_RECORD_TYPE,
  isMediaRecordType,
} from "@/features/media/domain/recordTypes";
import { MediaUploadError } from "@/features/media/domain/uploadError";
import { toMediaAssetView } from "@/features/media/domain/view";
import { resolveMediaRecordOwner } from "@/features/media/infrastructure/recordOwner";
import { storeMediaAsset } from "@/features/media/infrastructure/storage";
import {
  mediaUploadCost,
  RATE_LIMITED_MESSAGE,
} from "@/features/rate-limits/domain/rateLimitPolicy";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { rateLimitedHeaders } from "@/features/rate-limits/presentation/responses";
import { logError } from "@/features/shared/logError";

export const dynamic = "force-dynamic";

const RECORD_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

function jsonError(
  message: string,
  status: number,
  headers?: Record<string, string>,
) {
  return Response.json({ error: message }, { status, headers });
}

/**
 * メディアのアップロード。multipart/form-data で次のフィールドを受け取る。
 *
 * - `file`：本体（必須）
 * - `recordType`・`recordId`：添付先レコード（必須。レコードが実在することを確認する）
 * - `thumbnail`：動画から切り出した 1 場面の画像（動画では必須。画像では使わない）
 *
 * サムネイルは応答を返した後に作る。できるまでは、サムネイルの URL で元の画像を返す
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
  const recordType = formData.get("recordType");
  const recordId = formData.get("recordId");
  const thumbnail = formData.get("thumbnail");

  if (!(file instanceof Blob)) {
    return jsonError("ファイルが指定されていません", 400);
  }
  if (typeof recordType !== "string" || typeof recordId !== "string") {
    return jsonError("添付先のレコードが指定されていません", 400);
  }
  if (!RECORD_ID_PATTERN.test(recordId)) {
    return jsonError("添付先のレコード ID が正しくありません", 400);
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

  let catId: string | null;
  // 開発用のページ（`/dev/media`）からの、記録に添付しないアップロード。本番では受け付けない
  if (recordType === DEV_MEDIA_RECORD_TYPE && isDevPagesEnabled(env)) {
    catId = null;
  } else {
    if (!isMediaRecordType(recordType)) {
      return jsonError("添付先のレコード種別が正しくありません", 400);
    }
    const owner = await resolveMediaRecordOwner(recordType, recordId, env.DB);
    // 別の家の記録・メモリーへ移した猫の記録は、存在しない記録と同じ扱いにする
    if (
      !owner ||
      !(await canAttachToMediaRecordOwner(user.id, owner, env.DB))
    ) {
      return jsonError("添付先のレコードが見つかりませんでした", 404);
    }
    catId = owner.catId;
  }

  try {
    const asset = await storeMediaAsset(
      {
        recordType,
        recordId,
        catId,
        file,
        thumbnail: thumbnail instanceof Blob ? thumbnail : null,
      },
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
