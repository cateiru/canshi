import { getMediaAssetById } from "@/infrastructure/media/queries";
import {
  deleteMediaAssetRows,
  type MediaEnv,
} from "@/infrastructure/media/storage";
import { canDeleteMediaAsset } from "./access";

/**
 * ユーザーが削除してよいメディアを、R2 のオブジェクトごと削除する。
 * 見つからない・参照できない・削除してはいけないメディアなら、何もせずに false
 */
export async function deleteMediaAssetForUser(
  userId: string,
  assetId: string,
  env: MediaEnv,
): Promise<boolean> {
  const asset = await getMediaAssetById(assetId, env.DB);
  if (!asset || !(await canDeleteMediaAsset(userId, asset, env.DB))) {
    return false;
  }
  await deleteMediaAssetRows([asset], env);
  return true;
}
