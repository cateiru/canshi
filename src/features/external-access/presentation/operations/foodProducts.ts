import { z } from "zod";
import {
  FOOD_AMOUNT_UNITS,
  FOOD_PRODUCT_LIFE_STAGES,
  type FoodProduct,
} from "@/db/schema";
import {
  createFoodProduct,
  updateFoodProduct,
} from "@/features/food-products/application/mutations";
import { FOOD_PRODUCT_ARCHIVED_MESSAGE } from "@/features/food-products/domain/labels";
import { FOOD_PRODUCT_MEDIA_TYPE } from "@/features/food-products/domain/media";
import { foodProductFormSchema } from "@/features/food-products/domain/schema";
import {
  getFoodProductForUser,
  listFoodProductsByHouseholdIds,
} from "@/features/food-products/infrastructure/queries";
import { MAX_DECODE_PIXELS } from "@/features/media/domain/thumbnailSize";
import {
  listMediaAssetsByRecord,
  listRecordIdsWithMedia,
} from "@/features/media/infrastructure/queries";
import {
  deleteMediaAssetRows,
  MediaUploadError,
  storeMediaAsset,
} from "@/features/media/infrastructure/storage";
import { isHouseholdAllowed } from "../../domain/permissionRules";
import {
  checkHouseholdOperation,
  householdNotFoundError,
  type OperationContext,
  resolveHouseholdIdsForOperation,
  resolveHouseholdOperation,
} from "./context";
import {
  type FormValues,
  mergeFormValues,
  parseFormValues,
  toOptionalValue,
} from "./formValues";
import {
  decodeImageBase64,
  INVALID_IMAGE_ERROR,
  MAX_IMAGE_BASE64_LENGTH,
} from "./imageArgs";
import { assertImageUploadAllowed } from "./imageRateLimit";
import {
  errorResult,
  jsonResult,
  notFoundError,
  type OperationRegistry,
} from "./registry";

const PRODUCT_DESCRIPTION =
  "amountUnit は量の単位（g=フードなど重さで量る商品、ml=スープ・ミルクなど液体の商品。省略すると g）。" +
  "kcalPer100g（100g あたりのカロリー。amountUnit が ml なら 100ml あたり）と" +
  "packageAmountG（内容量。amountUnit の単位で g か ml）は正の数。" +
  "packageUnit は内容量の単位（「本」「袋」など。1 本 14g なら packageAmountG=14、packageUnit=本）。" +
  "nutritionType は complete=総合栄養食、general=一般食。" +
  "textureType は dry=ドライ、wet=ウェット、soup=スープ。" +
  `lifeStages は対象の猫（${FOOD_PRODUCT_LIFE_STAGES.join("・")}。kitten=子猫、adult=成猫、` +
  "senior=シニア、care=療法食などのケア）で、複数を指定できる。" +
  "targetBreed は対象の猫種（未指定ならすべての猫種向け）。";

const IMAGE_DESCRIPTION =
  "商品の画像（JPEG・PNG・WebP・GIF）を base64 で指定する（data URL の形式も可）。" +
  `サムネイルをサーバーで作るため、画素数は ${MAX_DECODE_PIXELS / 1_000_000} 百万画素以下にする` +
  "（長辺 2000px 程度に縮小してから送る）。指定すると今の画像を置き換える。";

const productFields = {
  name: z.string().optional().describe("商品名（100文字以内）"),
  manufacturer: z
    .string()
    .nullable()
    .optional()
    .describe("メーカー名（50文字以内）。null を指定すると空にする"),
  amountUnit: z
    .enum(FOOD_AMOUNT_UNITS)
    .optional()
    .describe(
      "量の単位（g・ml）。カロリー・内容量と、ごはんの記録・プリセットの量はこの単位になる。追加で省略すると g",
    ),
  kcalPer100g: z
    .number()
    .optional()
    .describe("100g（amountUnit が ml なら 100ml）あたりのカロリー（kcal）"),
  packageAmountG: z
    .number()
    .optional()
    .describe("内容量（amountUnit の単位。g か ml）"),
  packageUnit: z
    .string()
    .nullable()
    .optional()
    .describe(
      "内容量の単位（10文字以内）。null を指定すると商品全体の内容量にする",
    ),
  nutritionType: z.enum(["complete", "general"]).optional(),
  textureType: z.enum(["dry", "wet", "soup"]).optional(),
  lifeStages: z.array(z.enum(FOOD_PRODUCT_LIFE_STAGES)).optional(),
  targetBreed: z
    .string()
    .nullable()
    .optional()
    .describe(
      "対象の猫種（50文字以内）。null を指定するとすべての猫種向けにする",
    ),
  image: z
    .string()
    .max(MAX_IMAGE_BASE64_LENGTH)
    .optional()
    .describe(IMAGE_DESCRIPTION),
};

function toFoodProductSummary(product: FoodProduct, hasImage: boolean) {
  return {
    id: product.id,
    householdId: product.householdId,
    name: product.name,
    manufacturer: product.manufacturer,
    amountUnit: product.amountUnit,
    kcalPer100g: product.kcalPer100g,
    packageAmountG: product.packageAmountG,
    packageUnit: product.packageUnit,
    nutritionType: product.nutritionType,
    textureType: product.textureType,
    lifeStages: product.lifeStages,
    targetBreed: product.targetBreed,
    hasImage,
  };
}

function toFormValues(product: FoodProduct): FormValues {
  return {
    name: product.name,
    manufacturer: toOptionalValue(product.manufacturer),
    amountUnit: product.amountUnit,
    kcalPer100g: product.kcalPer100g,
    packageAmountG: product.packageAmountG,
    packageUnit: toOptionalValue(product.packageUnit),
    nutritionType: product.nutritionType,
    textureType: product.textureType,
    lifeStages: product.lifeStages,
    targetBreed: toOptionalValue(product.targetBreed),
  };
}

/** フォームの値に含めない引数を除く */
function formArgs(args: Record<string, unknown>) {
  const { id: _id, householdId: _householdId, image: _image, ...rest } = args;
  return rest;
}

/**
 * 商品の画像を保存し、それまでの画像を消す（商品の画像は 1 枚）。
 * 失敗したら 結果として返すメッセージ
 */
async function replaceFoodProductImage(
  ctx: OperationContext,
  userId: string,
  productId: string,
  image: Uint8Array<ArrayBuffer>,
): Promise<string | null> {
  let asset: { id: string };
  try {
    await assertImageUploadAllowed(ctx, userId, image);
    asset = await storeMediaAsset(
      {
        file: new Blob([image]),
        recordType: FOOD_PRODUCT_MEDIA_TYPE,
        recordId: productId,
        catId: null,
      },
      ctx.env,
    );
  } catch (error) {
    if (error instanceof MediaUploadError) {
      return `画像を保存できませんでした。${error.message}`;
    }
    throw error;
  }
  const previous = (
    await listMediaAssetsByRecord(
      FOOD_PRODUCT_MEDIA_TYPE,
      productId,
      ctx.env.DB,
    )
  ).filter(({ id }) => id !== asset.id);
  await deleteMediaAssetRows(previous, ctx.env);
  return null;
}

/**
 * ごはん商品の読み取り・追加・編集のツールを登録する。扱えるのは、読み取りを許可している家で、
 * その操作を許可している家の商品に限る
 */
export function registerFoodProductOperations(
  registry: OperationRegistry,
  ctx: OperationContext,
) {
  registry.register(
    "list_food_products",
    {
      title: "ごはん商品の一覧を取得",
      description:
        "家に登録されているごはん商品の一覧を新しい順に取得する。" +
        "ごはんの記録・プリセットの foodProductId に使う。householdId を指定するとその家の商品に絞り込む。" +
        "ユーザーがごはん商品の読み取りを許可している家の商品だけを含む。" +
        "保管庫に移した商品（もう使わない商品）は含まない。",
      inputSchema: {
        householdId: z
          .string()
          .optional()
          .describe("家の ID（list_households で取得できる）"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ householdId }) => {
      const resolved = await resolveHouseholdIdsForOperation(
        ctx,
        "foodProduct:read",
        householdId,
      );
      if ("error" in resolved) {
        return errorResult(resolved.error);
      }
      const { householdIds } = resolved;
      const products = await listFoodProductsByHouseholdIds(
        householdIds,
        ctx.env.DB,
      );
      const withImage = await listRecordIdsWithMedia(
        FOOD_PRODUCT_MEDIA_TYPE,
        products.map((product) => product.id),
        ctx.env.DB,
      );
      return jsonResult({
        foodProducts: products.map((product) =>
          toFoodProductSummary(product, withImage.has(product.id)),
        ),
      });
    },
  );

  registry.register(
    "create_food_product",
    {
      title: "ごはん商品を追加",
      description:
        "家にごはん商品を 1 件追加し、追加した商品の ID を返す。" +
        "name・kcalPer100g・packageAmountG・nutritionType・textureType は必須。" +
        PRODUCT_DESCRIPTION +
        "画像を保存できなかったときも商品は追加し、imageError に理由を返す。",
      inputSchema: {
        householdId: z
          .string()
          .describe("商品を追加する家の ID（list_households で取得できる）"),
        ...productFields,
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const resolved = await resolveHouseholdOperation(
        ctx,
        args.householdId,
        "foodProduct:create",
      );
      if ("error" in resolved) {
        return errorResult(resolved.error);
      }
      const parsed = parseFormValues(
        foodProductFormSchema,
        mergeFormValues({}, formArgs(args)),
      );
      if ("error" in parsed) {
        return errorResult(parsed.error);
      }
      const image =
        args.image === undefined ? undefined : decodeImageBase64(args.image);
      if (image === null) {
        return errorResult(INVALID_IMAGE_ERROR);
      }
      // ユーザーが家のメンバーでなければ追加しない（`createFoodProduct` 参照）
      const id = await createFoodProduct(
        resolved.userId,
        args.householdId,
        parsed.data,
        ctx.env.DB,
      );
      if (!id) {
        return errorResult(householdNotFoundError(args.householdId));
      }
      const imageError = image
        ? await replaceFoodProductImage(ctx, resolved.userId, id, image)
        : null;
      return jsonResult(imageError ? { id, imageError } : { id });
    },
  );

  registry.register(
    "update_food_product",
    {
      title: "ごはん商品を編集",
      description:
        "ごはん商品を 1 件編集する。指定した項目だけを変更し、省略した項目は今の値のまま。" +
        "保管庫に移した商品は編集できない（保管庫から戻すのは CANSHI の画面で行う）。" +
        PRODUCT_DESCRIPTION,
      inputSchema: {
        id: z.string().describe("商品の ID（list_food_products で取得できる）"),
        ...productFields,
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
    },
    async (args) => {
      const resolved = await ctx.resolveAccess();
      if ("error" in resolved) {
        return errorResult(resolved.error);
      }
      const notFound = notFoundError(
        `id="${args.id}" のごはん商品が見つかりません`,
      );
      const product = await getFoodProductForUser(
        resolved.userId,
        args.id,
        ctx.env.DB,
      );
      if (
        !product?.householdId ||
        !isHouseholdAllowed(resolved.permissions, product.householdId)
      ) {
        return errorResult(notFound);
      }
      const operationError = await checkHouseholdOperation(
        ctx,
        resolved,
        product.householdId,
        "foodProduct:update",
      );
      if (operationError) {
        return errorResult(operationError);
      }
      const parsed = parseFormValues(
        foodProductFormSchema,
        mergeFormValues(toFormValues(product), formArgs(args)),
      );
      if ("error" in parsed) {
        return errorResult(parsed.error);
      }
      const image =
        args.image === undefined ? undefined : decodeImageBase64(args.image);
      if (image === null) {
        return errorResult(INVALID_IMAGE_ERROR);
      }
      const result = await updateFoodProduct(
        resolved.userId,
        args.id,
        parsed.data,
        ctx.env.DB,
      );
      if (result !== "ok") {
        return errorResult(
          result === "archived" ? FOOD_PRODUCT_ARCHIVED_MESSAGE : notFound,
        );
      }
      if (image) {
        const imageError = await replaceFoodProductImage(
          ctx,
          resolved.userId,
          args.id,
          image,
        );
        if (imageError) {
          return errorResult(`商品は保存しましたが、${imageError}`);
        }
      }
      return jsonResult({ id: args.id });
    },
  );
}
