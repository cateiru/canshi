import type { CatalogPackageSize } from "@/db/schema";
import { FOOD_PRODUCT_MEDIA_TYPE } from "@/features/food-products/domain/media";
import { createFoodProductRepository } from "@/features/food-products/infrastructure/foodProductRepository";
import { getHouseholdForUser } from "@/features/households/infrastructure/queries";
import {
  formatBytes,
  hasStorageCapacity,
  resolveMediaLimits,
} from "@/features/media/domain/limits";
import type { MediaSaveError } from "@/features/media/domain/saveError";
import { MediaUploadError } from "@/features/media/domain/uploadError";
import {
  listMediaAssetsByRecord,
  sumMediaStorageBytes,
} from "@/features/media/infrastructure/queries";
import {
  type MediaEnv,
  readMediaObject,
  storeMediaAsset,
} from "@/features/media/infrastructure/storage";
import { logError } from "@/features/shared/logError";
import { toCatalogFoodProductContent } from "../domain/catalogFoodProduct";
import type { CatalogFoodProductImageFile } from "../domain/catalogFoodProductRepository";
import { CATALOG_FOOD_PRODUCT_MEDIA_TYPE } from "../domain/media";
import type { CatalogFoodProductInput } from "../domain/schema";
import { createCatalogFoodProductRepository } from "../infrastructure/catalogFoodProductRepository";
import {
  getCatalogFoodProduct,
  listAddedCatalogFoodProducts,
} from "../infrastructure/queries";

/*
 * 共通のごはん商品の保存（ユースケース）。登録・更新・画像の差し替えは AI との接続（MCP）から使い、
 * admin のユーザーであることは呼び出し元で確かめる（管理画面は `packages/admin` で別に書く）。MCP は Next.js（OpenNext）の外で動き
 * `getCloudflareContext()` を使えないため、D1・R2 は引数で受け取る
 */

/** 共通のごはん商品を登録し、ID を返す */
export async function createCatalogFoodProduct(
  values: CatalogFoodProductInput,
  d1?: D1Database,
): Promise<string> {
  return createCatalogFoodProductRepository(d1).add(
    toCatalogFoodProductContent(values),
  );
}

/**
 * 共通のごはん商品を更新する。家に追加済みのごはん商品は内容を写したものなので、変更は
 * 反映されない。商品がなければ false
 */
export async function updateCatalogFoodProduct(
  id: string,
  values: CatalogFoodProductInput,
  d1?: D1Database,
): Promise<boolean> {
  return createCatalogFoodProductRepository(d1).update(
    id,
    toCatalogFoodProductContent(values),
  );
}

/**
 * 共通のごはん商品の画像を差し替える（画像は 1 商品に 1 枚）。
 * 保存容量の上限は、削除するこの商品の今の画像の分を差し引いた、差し替え後の使用容量で確かめ、
 * 超えるときは `MediaUploadError` を投げる。商品がなければ何も保存せずに false
 */
export async function replaceCatalogFoodProductImage(
  productId: string,
  image: CatalogFoodProductImageFile,
  env: MediaEnv,
): Promise<boolean> {
  const repository = createCatalogFoodProductRepository(
    env.DB,
    env.MEDIA_BUCKET,
  );
  const limits = resolveMediaLimits();
  const usedBytes =
    (await sumMediaStorageBytes(env.DB)) -
    (await repository.sumImageBytes(productId));
  if (!hasStorageCapacity(usedBytes, image.bytes.byteLength, limits)) {
    throw new MediaUploadError(
      `保存容量の上限（${formatBytes(limits.storageLimitBytes)}）を超えるためアップロードできません`,
      507,
    );
  }
  return repository.replaceImage(productId, image);
}

/** 家に追加できなかった理由 */
export type AddCatalogFoodProductFailure =
  /** 追加済みで、保管庫にある */
  | "archived"
  /** 選んだ内容量が、商品の候補にない */
  | "packageSizeNotFound"
  /** 商品がない・家に所属していない */
  | "notFound";

/** 商品を追加できても、画像を写せなかったときは `mediaError` に理由を入れる */
export type AddCatalogFoodProductResult =
  | { foodProductId: string; mediaError?: MediaSaveError }
  | { failure: AddCatalogFoodProductFailure };

/**
 * 共通のごはん商品の内容を、画像とあわせて写し、家のごはん商品を追加する。
 * 同じ家にすでに追加してあれば（別の内容量を選んでも）重ねて追加せず、その商品を返す。
 * ただし、保管庫にある商品は一覧に出ないため、理由を返す
 */
export async function addCatalogFoodProductToHousehold(
  userId: string,
  householdId: string,
  catalogFoodProductId: string,
  packageSize: CatalogPackageSize,
  env?: MediaEnv,
): Promise<AddCatalogFoodProductResult> {
  // 家のメンバーであること・選んだ内容量が候補にあることは、リポジトリの文の中で確かめる
  const createdId = await createFoodProductRepository(
    env?.DB,
  ).addFromCatalogForMember(
    userId,
    householdId,
    catalogFoodProductId,
    packageSize,
  );
  if (createdId) {
    try {
      await copyCatalogImage(catalogFoodProductId, createdId, env);
    } catch (error) {
      // 画像を保存できなくても（保存容量の上限など）、商品は追加したままにする。
      // 画像は追加した後に商品の編集から登録し直せる
      logError("共通のごはん商品の画像を保存できませんでした", error);
      return {
        foodProductId: createdId,
        mediaError: {
          code: "failed",
          message:
            error instanceof MediaUploadError
              ? error.message
              : "画像を写せませんでした。商品の編集から登録し直してください",
        },
      };
    }
    return { foodProductId: createdId };
  }

  if (!(await getHouseholdForUser(userId, householdId, env?.DB))) {
    return { failure: "notFound" };
  }
  const added = (await listAddedCatalogFoodProducts(householdId, env?.DB)).get(
    catalogFoodProductId,
  );
  if (added) {
    return added.isArchived
      ? { failure: "archived" }
      : { foodProductId: added.foodProductId };
  }
  // 家に所属していて商品もあるなら、選んだ内容量が候補になかった
  return {
    failure: (await getCatalogFoodProduct(catalogFoodProductId, env?.DB))
      ? "packageSizeNotFound"
      : "notFound",
  };
}

/**
 * 共通のごはん商品の画像を、家に追加した商品の画像として保存し直す。家の商品の画像は家ごとに
 * 差し替え・削除できるため、R2 のオブジェクトを共有せず、通常のアップロードと同じ経路
 * （メタデータの除去・サムネイルの作成・保存容量の確認）で別のオブジェクトにする
 */
async function copyCatalogImage(
  catalogFoodProductId: string,
  foodProductId: string,
  env?: MediaEnv,
) {
  const [image] = await listMediaAssetsByRecord(
    CATALOG_FOOD_PRODUCT_MEDIA_TYPE,
    catalogFoodProductId,
    env?.DB,
  );
  if (!image) {
    return;
  }
  const file = await readMediaObject(image.objectKey, env);
  if (!file) {
    throw new Error("共通のごはん商品の画像のファイルが見つかりません");
  }
  await storeMediaAsset(
    {
      recordType: FOOD_PRODUCT_MEDIA_TYPE,
      recordId: foodProductId,
      catId: null,
      file,
    },
    env,
  );
}
