import { deleteMediaAssetForUser } from "@/application/media/remove";
import type { MediaAsset } from "@/db/schema";
import type { MediaRecordType } from "@/domain/media/recordTypes";
import type { MediaSaveError } from "@/domain/media/saveError";
import { toMediaAssetView } from "@/domain/media/view";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import { notFoundError } from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import {
  listMediaAssetsByIds,
  listMediaAssetsByRecords,
} from "@/infrastructure/media/queries";
import { deletePendingMediaAsset } from "@/infrastructure/media/storage";
import { saveRecordMedia } from "./saveRecordMedia";

/** アップロードした写真・動画 */
export const mediaAssetRef = graphqlObjectRef<MediaAsset>("MediaAsset");

/** 本体は保存できて、添付だけを保存できなかった理由。保存の結果（`defineSavePayload`）に入れる */
export const mediaSaveErrorRef =
  graphqlObjectRef<MediaSaveError>("MediaSaveError");

const recordMediaLoader = graphqlLoader<MediaAsset[], string>(
  (recordIds, recordType, { env }) =>
    listMediaAssetsByRecords(recordType, [...new Set(recordIds)], env.DB),
);

const mediaAssetLoader = graphqlLoader<MediaAsset>((ids, _args, { env }) =>
  listMediaAssetsByIds(ids, env.DB),
);

/**
 * 1 枚の画像（猫のプロフィール画像・ユーザーのアイコンなど）を ID で読む。ID は、ログイン中のユーザーが
 * 参照できることを確かめたデータから取ったものだけを渡すこと
 */
export async function loadMediaAsset(
  ctx: GraphqlContext,
  id: string | null,
): Promise<MediaAsset | null> {
  return id == null
    ? null
    : ((await mediaAssetLoader(ctx, null).load(id)) ?? null);
}

/** 1 件の記録に添付する写真・動画の数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_MEDIA = 4;

/**
 * 記録に添付した写真・動画の項目。写真を持つ型に `media: t.field(recordMediaField(builder, "poop_record"))`
 * のように足す。記録ごとの読み取りは 1 回にまとめる
 */
export function recordMediaField(
  builder: GraphqlBuilder,
  recordType: MediaRecordType,
) {
  return {
    type: [mediaAssetRef(builder)] as [ReturnType<typeof mediaAssetRef>],
    description: "添付した写真・動画。表示する順",
    complexity: { field: 1, multiplier: TYPICAL_MEDIA },
    resolve: async (
      { id }: { id: string },
      _args: unknown,
      ctx: GraphqlContext,
    ) => (await recordMediaLoader(ctx, recordType).load(id)) ?? [],
  };
}

/** ごはん商品のように、画像を 1 枚だけ持つ型の項目。読み取りは `recordMediaField` とまとめる */
export function recordImageField(builder: GraphqlBuilder, recordType: string) {
  return {
    type: mediaAssetRef(builder),
    nullable: true as const,
    description: "画像",
    resolve: async (
      { id }: { id: string },
      _args: unknown,
      ctx: GraphqlContext,
    ) => (await recordMediaLoader(ctx, recordType).load(id))?.[0] ?? null,
  };
}

/** 作成・編集の入力の `mediaAssetIds` に付ける説明 */
export const MEDIA_ASSET_IDS_INPUT = {
  description:
    "添付する写真・動画の ID を、表示する順に並べたもの。先にアップロードした下書き（POST /api/media/uploads の応答の ID）と、もう付いているものを指定する。省略すると変えず、含めなかったもの（null なら全部）は削除する",
} as const;

/**
 * 保存した記録の添付を、入力の `mediaAssetIds` に揃える。省略されていれば何もしない。
 * 記録は保存できているため、失敗してもエラーにせず、保存の結果の `mediaError` に入れる値を返す
 */
export async function saveInputMedia(
  { user, env }: GraphqlContext,
  recordType: MediaRecordType,
  recordId: string,
  mediaAssetIds: readonly string[] | null | undefined,
): Promise<MediaSaveError | null> {
  if (mediaAssetIds === undefined) {
    return null;
  }
  return saveRecordMedia(
    recordType,
    recordId,
    [...new Set(mediaAssetIds)],
    user.id,
    env,
  );
}

/** 画像を 1 枚だけ持つものの画像を、入力の `imageId` に揃える。省略されていれば何もせず、null なら外す */
export function saveInputImage(
  ctx: GraphqlContext,
  recordType: MediaRecordType,
  recordId: string,
  imageId: string | null | undefined,
): Promise<MediaSaveError | null> {
  return saveInputMedia(
    ctx,
    recordType,
    recordId,
    imageId == null ? imageId : [imageId],
  );
}

/** 写真・動画の型と、1 つずつの削除を足す。ファイルの本体は GraphQL で送らない */
export function defineMediaGraphql(builder: GraphqlBuilder) {
  const MediaKindEnum = builder.enumType("MediaKind", {
    values: graphqlEnumValues(["image", "video"]),
  });
  const MediaSaveErrorCodeEnum = builder.enumType("MediaSaveErrorCode", {
    description:
      "RECORD_NOT_FOUND=添付先がなくなった、MEDIA_NOT_FOUND=添付の一部が見つからない（ほかは保存した）、FAILED=サーバーのエラー（もう一度保存すれば直ることがある）",
    values: graphqlEnumValues([
      "record_not_found",
      "media_not_found",
      "failed",
    ]),
  });

  builder.objectType(mediaAssetRef(builder), {
    description: "アップロードした写真・動画",
    fields: (t) => ({
      id: t.exposeID("id"),
      kind: t.field({
        type: MediaKindEnum,
        resolve: (asset) => toMediaAssetView(asset).kind,
      }),
      mimeType: t.exposeString("mimeType"),
      sizeBytes: t.exposeInt("sizeBytes"),
      width: t.exposeInt("width", {
        nullable: true,
        description: "幅（px）。動画では、表示のときの縦横比を決めるための値",
      }),
      height: t.exposeInt("height", { nullable: true }),
      url: t.string({
        directives: { internal: {} },
        description:
          "元のファイルのパス（/media/…）。読むにはログインが要る。スマホアプリは Authorization ヘッダーを付けて読む",
        resolve: (asset) => toMediaAssetView(asset).url,
      }),
      thumbnailUrl: t.string({
        directives: { internal: {} },
        nullable: true,
        description:
          "小さくした画像のパス。動画では、1 場面の画像。アップロードの直後など、まだ小さくできていない間は、同じパスで元の画像を返す。url と同じく、読むにはログインが要る",
        resolve: (asset) => toMediaAssetView(asset).thumbnailUrl,
      }),
    }),
  });

  builder.objectType(mediaSaveErrorRef(builder), {
    description:
      "本体は保存できて、添付だけを保存できなかった理由。本体を保存し直すときは、作成ではなく編集を使う",
    fields: (t) => ({
      code: t.expose("code", { type: MediaSaveErrorCodeEnum }),
      message: t.exposeString("message", {
        description: "利用者に見せる文言",
      }),
    }),
  });

  builder.mutationField("deleteMediaAsset", (t) =>
    t.id({
      description:
        "記録などに添付した写真・動画を削除し、その ID を返す。元に戻せない",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_parent, { id }, { user, env }) => {
        if (!(await deleteMediaAssetForUser(user.id, id, env))) {
          throw notFoundError("メディア");
        }
        return id;
      },
    }),
  );
  builder.mutationField("discardPendingMedia", (t) =>
    t.id({
      description:
        "アップロードした後、記録に添付せずに取り消した下書きを削除し、その ID を返す。下書きがなくなっていても成功にする",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_parent, { id }, { user, env }) => {
        await deletePendingMediaAsset(id, user.id, env);
        return id;
      },
    }),
  );
}
