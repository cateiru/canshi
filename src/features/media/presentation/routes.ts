import type { Context } from "hono";
import {
  canAccessMediaAsset,
  canAttachToMediaRecordOwner,
} from "@/application/media/access";
import { createThumbnails } from "@/application/media/thumbnails";
import {
  DEV_MEDIA_RECORD_TYPE,
  isMediaRecordType,
} from "@/domain/media/recordTypes";
import { MediaUploadError } from "@/domain/media/uploadError";
import { toMediaAssetView } from "@/domain/media/view";
import {
  mediaUploadCost,
  RATE_LIMITED_MESSAGE,
} from "@/domain/rate-limits/rateLimitPolicy";
import { requireSession } from "@/features/auth/presentation/requireSession";
import { rateLimitedHeaders } from "@/features/rate-limits/presentation/responses";
import { deferWith } from "@/features/shared/defer";
import { logError } from "@/features/shared/logError";
import { isDevPagesEnabled } from "@/infrastructure/auth/developmentLogin";
import { getMediaAssetById } from "@/infrastructure/media/queries";
import { resolveMediaRecordOwner } from "@/infrastructure/media/recordOwner";
import { serveR2Object, serveThumbnail } from "@/infrastructure/media/serve";
import {
  deleteStalePendingMediaAssets,
  storeMediaAsset,
  storePendingMediaAsset,
} from "@/infrastructure/media/storage";
import { isRateLimited } from "@/infrastructure/rate-limits/rateLimiter";
import type { ServerApp, ServerEnv } from "@/server/types";

const RECORD_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

type MediaContext = Context<ServerEnv>;

/** 送られてきたファイル。動画では、切り出した 1 場面の画像（`thumbnail`）も付く */
type UploadedFile = { file: Blob; thumbnail: Blob | null; formData: FormData };

/**
 * アップロードされたファイルを読む。保存容量などを短い時間に使い切られないよう、ユーザーごとに、大きさで重みを付けて
 * 数える。受け付けないときは、そのまま返す応答を返す
 */
async function readUploadedFile(
  c: MediaContext,
): Promise<UploadedFile | Response> {
  let formData: FormData;
  try {
    formData = await c.req.raw.formData();
  } catch {
    return c.json({ error: "リクエストの形式が正しくありません" }, 400);
  }
  const file = formData.get("file");
  const thumbnail = formData.get("thumbnail");
  if (!(file instanceof Blob)) {
    return c.json({ error: "ファイルが指定されていません" }, 400);
  }
  if (
    await isRateLimited(
      "media-upload",
      { userId: c.get("user").id },
      { cost: mediaUploadCost(file.size), env: c.env },
    )
  ) {
    return c.json({ error: RATE_LIMITED_MESSAGE }, 429, rateLimitedHeaders());
  }
  return {
    file,
    thumbnail: thumbnail instanceof Blob ? thumbnail : null,
    formData,
  };
}

type StoredMediaAsset = Awaited<ReturnType<typeof storeMediaAsset>>;

/** 保存して、画面で使う形を返す。サムネイルは応答を返した後に作り、できるまでは、サムネイルの URL で元の画像を返す */
async function respondStored(
  c: MediaContext,
  store: () => Promise<StoredMediaAsset>,
  toView: (asset: StoredMediaAsset) => object = toMediaAssetView,
): Promise<Response> {
  try {
    const asset = await store();
    deferWith(c.executionCtx)(() => createThumbnails([asset], c.env));
    return c.json({ asset: toView(asset) }, 201);
  } catch (error) {
    if (error instanceof MediaUploadError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    logError("メディアのアップロードに失敗しました", error);
    return c.json({ error: "アップロードに失敗しました" }, 500);
  }
}

/**
 * 記録に添付するアップロード。multipart/form-data で、本体（`file`）・添付先（`recordType`・`recordId`。レコードが
 * 実在することを確認する）・動画から切り出した 1 場面の画像（`thumbnail`。動画では必須）を受け取る
 */
async function uploadToRecord(c: MediaContext): Promise<Response> {
  const uploaded = await readUploadedFile(c);
  if (uploaded instanceof Response) {
    return uploaded;
  }
  const { file, thumbnail, formData } = uploaded;
  const recordType = formData.get("recordType");
  const recordId = formData.get("recordId");
  if (typeof recordType !== "string" || typeof recordId !== "string") {
    return c.json({ error: "添付先のレコードが指定されていません" }, 400);
  }
  if (!RECORD_ID_PATTERN.test(recordId)) {
    return c.json({ error: "添付先のレコード ID が正しくありません" }, 400);
  }

  let catId: string | null = null;
  // 開発用のページ（`/dev/media`）からの、記録に添付しないアップロード。本番では受け付けない
  if (recordType !== DEV_MEDIA_RECORD_TYPE || !isDevPagesEnabled(c.env)) {
    if (!isMediaRecordType(recordType)) {
      return c.json({ error: "添付先のレコード種別が正しくありません" }, 400);
    }
    const owner = await resolveMediaRecordOwner(recordType, recordId, c.env.DB);
    // 別の家の記録・メモリーへ移した猫の記録は、存在しない記録と同じ扱いにする
    if (
      !owner ||
      !(await canAttachToMediaRecordOwner(c.get("user").id, owner, c.env.DB))
    ) {
      return c.json({ error: "添付先のレコードが見つかりませんでした" }, 404);
    }
    catId = owner.catId;
  }
  return respondStored(c, () =>
    storeMediaAsset({ recordType, recordId, catId, file, thumbnail }, c.env),
  );
}

/**
 * フォームでファイルを選んだ時点で呼ぶ、記録に紐付けない下書きのアップロード。返した ID をフォームの送信時に渡すと、
 * 記録の保存と同時に紐付く（`syncRecordMedia`）。紐付かないまま放置された下書きは、次回以降のアップロード時に削除する
 *
 * 外部接続の API からも、トークンのユーザーの下書きとして呼ぶ（`toView` で、応答に載せるものを変える）
 */
export async function uploadPending(
  c: MediaContext,
  toView?: (asset: StoredMediaAsset) => object,
): Promise<Response> {
  const uploaded = await readUploadedFile(c);
  if (uploaded instanceof Response) {
    return uploaded;
  }
  const { file, thumbnail } = uploaded;
  return respondStored(
    c,
    async () => {
      // 放置された下書きも保存容量に数えるため、容量の判定より先に片付ける
      await deleteStalePendingMediaAssets(new Date(), c.env).catch((error) => {
        logError("古い下書きの削除に失敗しました", error);
      });
      return storePendingMediaAsset(
        { file, thumbnail },
        c.get("user").id,
        c.env,
      );
    },
    toView,
  );
}

/** 参照できるメディアを返す。別の家の猫のメディアは、存在を明かさないよう、見つからないものと区別しない */
async function findAccessibleAsset(c: MediaContext, assetId: string) {
  const asset = await getMediaAssetById(assetId, c.env.DB);
  return asset && (await canAccessMediaAsset(c.get("user").id, asset, c.env.DB))
    ? asset
    : null;
}

export function defineMediaRoutes(app: ServerApp) {
  app.post("/api/media", requireSession, uploadToRecord);
  app.post("/api/media/uploads", requireSession, (c) => uploadPending(c));

  // 元データの配信
  app.get("/media/:assetId", requireSession, async (c) => {
    const asset = await findAccessibleAsset(c, c.req.param("assetId"));
    return asset
      ? serveR2Object(c.req.raw, asset.objectKey, asset.mimeType, c.env)
      : c.text("Not Found", 404);
  });
  // サムネイルの配信
  app.get("/media/:assetId/thumbnail", requireSession, async (c) => {
    const asset = await findAccessibleAsset(c, c.req.param("assetId"));
    return asset
      ? serveThumbnail(c.req.raw, asset, c.env)
      : c.text("Not Found", 404);
  });
}
