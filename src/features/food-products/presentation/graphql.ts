import {
  archiveFoodProduct,
  createFoodProduct,
  deleteFoodProduct,
  restoreFoodProduct,
  updateFoodProduct,
} from "@/application/food-products/mutations";
import {
  FOOD_AMOUNT_UNITS,
  FOOD_PRODUCT_LIFE_STAGES,
  type FoodProduct,
  foodProducts,
} from "@/db/schema";
import { HOUSEHOLD_NOT_ALLOWED_ERROR } from "@/domain/entity/cat";
import {
  type ChangeFoodProductResult,
  isArchivedFoodProduct,
} from "@/domain/entity/foodProduct";
import {
  FOOD_PRODUCT_ARCHIVE_IN_PRESET_MESSAGE,
  FOOD_PRODUCT_ARCHIVED_MESSAGE,
  FOOD_PRODUCT_IN_USE_MESSAGE,
  type FoodProductUsage,
} from "@/domain/food-products/labels";
import { FOOD_PRODUCT_MEDIA_TYPE } from "@/domain/food-products/media";
import { foodProductFormSchema } from "@/domain/food-products/schema";
import {
  type GraphqlBuilder,
  graphqlDefinition,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import {
  AppGraphqlError,
  invalidInputError,
  notFoundError,
  parseGraphqlInput,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import {
  householdRef,
  loadHousehold,
} from "@/features/households/presentation/graphql";
import {
  recordImageField,
  saveInputImage,
} from "@/features/media/presentation/graphql";
import {
  getFoodProductForUser,
  listArchivedFoodProductsForUser,
  listFoodProductsByIdsForUser,
  listFoodProductsForUser,
  listFoodProductUsedIn,
} from "@/infrastructure/food-products/queries";
import { toFoodProductFormValues } from "./formValues";

/** 家のごはん商品。ログイン中のユーザーが所属する家のものだけを返す */
export const foodProductRef = graphqlObjectRef<FoodProduct>("FoodProduct");

/** ごはん商品と共通のごはん商品の両方で使う enum */
export const foodProductEnums = graphqlDefinition((builder) => ({
  amountUnit: builder.enumType("FoodAmountUnit", {
    description:
      "量の単位。G=フードなど重さで量る商品、ML=スープ・ミルクなど液体の商品。商品のカロリー・内容量と、記録・プリセットの量はこの単位になる",
    values: graphqlEnumValues(FOOD_AMOUNT_UNITS),
  }),
  nutritionType: builder.enumType("FoodNutritionType", {
    description: "COMPLETE=総合栄養食、GENERAL=一般食",
    values: graphqlEnumValues(foodProducts.nutritionType.enumValues),
  }),
  textureType: builder.enumType("FoodTextureType", {
    values: graphqlEnumValues(foodProducts.textureType.enumValues),
  }),
  lifeStage: builder.enumType("FoodLifeStage", {
    description:
      "対象のねこ。KITTEN=キトン、ADULT=成猫、SENIOR=シニア、CARE=療養",
    values: graphqlEnumValues(FOOD_PRODUCT_LIFE_STAGES),
  }),
}));

/** 商品を保存した結果。共通のごはん商品を家に追加したときも使う */
export const saveFoodProductPayload = graphqlDefinition((builder) =>
  defineSavePayload(builder, "FoodProduct", foodProductRef(builder), {
    field: "foodProduct",
    hasMedia: true,
  }),
);

/** 家のごはん商品。`isArchived` で、一覧に出す商品と保管庫の商品を分ける */
const householdProductsLoader = graphqlLoader<
  FoodProduct[],
  { isArchived: boolean }
>(async (_householdIds, { isArchived }, { user, env }) =>
  Map.groupBy(
    await (isArchived
      ? listArchivedFoodProductsForUser(user.id, env.DB)
      : listFoodProductsForUser(user.id, env.DB)),
    // 列は null にできるが、所属する家から引いた商品には必ず家がある
    (product) => product.householdId as string,
  ),
);

const usedInLoader = graphqlLoader<FoodProductUsage[]>((ids, _args, { env }) =>
  listFoodProductUsedIn([...new Set(ids)], env.DB),
);

const foodProductLoader = graphqlLoader<FoodProduct>(
  async (ids, _args, { user, env }) =>
    new Map(
      (await listFoodProductsByIdsForUser(user.id, ids, env.DB)).map(
        (product) => [product.id, product],
      ),
    ),
);

/** 記録・プリセットの明細の商品を読む。ログイン中のユーザーが所属する家の商品でなければ null */
export async function loadFoodProduct(
  ctx: GraphqlContext,
  id: string,
): Promise<FoodProduct | null> {
  return (await foodProductLoader(ctx, null).load(id)) ?? null;
}

/** ログイン中のユーザーが所属する家の商品。別の家の商品は、存在しない商品と区別しない */
export async function requireFoodProduct(
  { user, env }: GraphqlContext,
  id: string,
): Promise<FoodProduct> {
  const product = await getFoodProductForUser(user.id, id, env.DB);
  if (!product) {
    throw notFoundError("商品");
  }
  return product;
}

/** 編集・削除の結果を確かめる */
function requireChanged(result: ChangeFoodProductResult) {
  if (result === "notFound") {
    throw notFoundError("商品");
  }
  if (result === "archived") {
    throw new AppGraphqlError("CONFLICT", FOOD_PRODUCT_ARCHIVED_MESSAGE);
  }
}

/** 1 つの家の商品の数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_FOOD_PRODUCTS = 30;

export function defineFoodProductGraphql(builder: GraphqlBuilder) {
  const enums = foodProductEnums(builder);
  const FoodProductUsageEnum = builder.enumType("FoodProductUsage", {
    values: graphqlEnumValues(["feeding_record", "feeding_preset"]),
  });

  builder.objectType(foodProductRef(builder), {
    description: "家のごはん商品",
    fields: (t) => ({
      id: t.exposeID("id"),
      household: t.field({
        type: householdRef(builder),
        description: "商品を管理する家。登録した後は変えられない",
        resolve: (product, _args, ctx) =>
          loadHousehold(ctx, product.householdId),
      }),
      name: t.exposeString("name"),
      manufacturer: t.exposeString("manufacturer", {
        nullable: true,
        description: "メーカー名",
      }),
      amountUnit: t.expose("amountUnit", { type: enums.amountUnit }),
      kcalPer100g: t.exposeFloat("kcalPer100g", {
        description: "100g（amountUnit が ML なら 100ml）あたりのカロリー",
      }),
      packageAmountG: t.exposeFloat("packageAmountG", {
        description:
          "内容量（amountUnit の単位）。packageUnit があれば 1 単位あたり、なければ商品全体",
      }),
      packageUnit: t.exposeString("packageUnit", {
        nullable: true,
        description: "内容量の単位（「本」「袋」など）",
      }),
      nutritionType: t.expose("nutritionType", { type: enums.nutritionType }),
      textureType: t.expose("textureType", { type: enums.textureType }),
      lifeStages: t.expose("lifeStages", {
        type: [enums.lifeStage],
        description: "対象のねこ。空なら未設定",
      }),
      targetBreed: t.exposeString("targetBreed", {
        nullable: true,
        description: "対象の猫種。null ならすべての猫種",
      }),
      image: t.field(recordImageField(builder, FOOD_PRODUCT_MEDIA_TYPE)),
      archivedAt: t.expose("archivedAt", {
        type: "DateTime",
        nullable: true,
        description:
          "保管庫に移した日時。null でなければ、記録・プリセットで新しく選べず、保管庫から戻すまで編集・削除できない",
      }),
      usedIn: t.field({
        type: [FoodProductUsageEnum],
        description:
          "この商品を使っているもの。空でなければ削除できず、FEEDING_PRESET があれば保管庫にも移せない",
        resolve: async ({ id }, _args, ctx) =>
          ((await usedInLoader(ctx, null).load(id)) ?? []).map((usage) =>
            usage === "feedingRecord" ? "feeding_record" : "feeding_preset",
          ),
      }),
      createdAt: t.expose("createdAt", { type: "DateTime" }),
      updatedAt: t.expose("updatedAt", { type: "DateTime" }),
    }),
  });

  builder.objectField(householdRef(builder), "foodProducts", (t) =>
    t.field({
      type: [foodProductRef(builder)],
      description: "家のごはん商品。新しく登録した順",
      args: {
        isArchived: t.arg.boolean({
          required: true,
          defaultValue: false,
          description: "true にすると、保管庫の商品を、移した新しい順に返す",
        }),
      },
      complexity: { field: 1, multiplier: TYPICAL_FOOD_PRODUCTS },
      resolve: async (household, { isArchived }, ctx) =>
        (await householdProductsLoader(ctx, { isArchived }).load(
          household.id,
        )) ?? [],
    }),
  );

  builder.queryField("foodProduct", (t) =>
    t.field({
      type: foodProductRef(builder),
      directives: { api: {} },
      nullable: true,
      description:
        "ごはん商品 1 件（保管庫の商品も返す）。存在しない・所属していない家の商品は、どちらも NOT_FOUND",
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, { id }, ctx) => requireFoodProduct(ctx, id),
    }),
  );

  defineFoodProductMutations(builder);
}

const IMAGE_ID_DESCRIPTION =
  "商品の画像。先にアップロードした下書きの ID（POST /api/media/uploads の応答の ID）";

function defineFoodProductMutations(builder: GraphqlBuilder) {
  const enums = foodProductEnums(builder);
  const kcalDescription =
    "100g（amountUnit が ML なら 100ml）あたりのカロリー。0 より大きい値";
  const packageAmountDescription =
    "内容量（amountUnit の単位）。0 より大きい値";
  const packageUnitDescription =
    "内容量の単位（「本」「袋」など）。10 文字以内。1 本 14g なら packageAmountG を 14、packageUnit を「本」にする";

  const CreateFoodProductInput = builder.inputType("CreateFoodProductInput", {
    fields: (t) => ({
      householdId: t.id({
        required: true,
        description: "商品を管理する家。登録した後は変えられない",
      }),
      name: t.string({ required: true, description: "100 文字以内" }),
      manufacturer: t.string({ description: "50 文字以内" }),
      amountUnit: t.field({
        type: enums.amountUnit,
        description: "省略すると G",
      }),
      kcalPer100g: t.float({ required: true, description: kcalDescription }),
      packageAmountG: t.float({
        required: true,
        description: packageAmountDescription,
      }),
      packageUnit: t.string({ description: packageUnitDescription }),
      nutritionType: t.field({ type: enums.nutritionType, required: true }),
      textureType: t.field({ type: enums.textureType, required: true }),
      lifeStages: t.field({ type: [enums.lifeStage] }),
      targetBreed: t.string({ description: "50 文字以内" }),
      imageId: t.id({ description: IMAGE_ID_DESCRIPTION }),
    }),
  });
  const UpdateFoodProductInput = builder.inputType("UpdateFoodProductInput", {
    description:
      "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
    fields: (t) => ({
      name: t.string({ description: "100 文字以内" }),
      manufacturer: t.string({ description: "50 文字以内" }),
      amountUnit: t.field({ type: enums.amountUnit }),
      kcalPer100g: t.float({ description: kcalDescription }),
      packageAmountG: t.float({ description: packageAmountDescription }),
      packageUnit: t.string({ description: packageUnitDescription }),
      nutritionType: t.field({ type: enums.nutritionType }),
      textureType: t.field({ type: enums.textureType }),
      lifeStages: t.field({ type: [enums.lifeStage] }),
      targetBreed: t.string({ description: "50 文字以内" }),
      imageId: t.id({
        description: `${IMAGE_ID_DESCRIPTION}。null を指定すると画像を外す`,
      }),
    }),
  });
  const SaveFoodProductPayload = saveFoodProductPayload(builder);

  builder.mutationField("createFoodProduct", (t) =>
    t.field({
      type: SaveFoodProductPayload,
      directives: { api: {} },
      description: "家にごはん商品を登録する",
      args: { input: t.arg({ type: CreateFoodProductInput, required: true }) },
      resolve: async (_root, { input }, ctx) => {
        const { householdId, imageId, ...values } = input;
        const id = await createFoodProduct(
          ctx.user.id,
          householdId,
          parseFoodProductInput(values),
          ctx.env.DB,
        );
        if (!id) {
          throw invalidInputError({
            householdId: [HOUSEHOLD_NOT_ALLOWED_ERROR],
          });
        }
        const mediaError = await saveInputImage(
          ctx,
          FOOD_PRODUCT_MEDIA_TYPE,
          id,
          imageId,
        );
        return { item: await requireFoodProduct(ctx, id), mediaError };
      },
    }),
  );

  builder.mutationField("updateFoodProduct", (t) =>
    t.field({
      type: SaveFoodProductPayload,
      directives: { api: {} },
      description:
        "ごはん商品を編集する。保管庫の商品は編集できない（CONFLICT）",
      args: {
        id: t.arg.id({ required: true }),
        input: t.arg({ type: UpdateFoodProductInput, required: true }),
      },
      resolve: async (_root, { id, input }, ctx) => {
        const { imageId, ...values } = input;
        const product = await requireFoodProduct(ctx, id);
        requireChanged(
          await updateFoodProduct(
            ctx.user.id,
            product.id,
            parseFoodProductInput(values, product),
            ctx.env.DB,
          ),
        );
        const mediaError = await saveInputImage(
          ctx,
          FOOD_PRODUCT_MEDIA_TYPE,
          product.id,
          imageId,
        );
        return { item: await requireFoodProduct(ctx, product.id), mediaError };
      },
    }),
  );

  builder.mutationField("deleteFoodProduct", (t) =>
    t.id({
      description:
        "ごはん商品を削除し、その ID を返す。記録・プリセットに使われている商品と、保管庫の商品は削除できない（CONFLICT）",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        const result = await deleteFoodProduct(ctx.user.id, id, ctx.env);
        if (result.status === "inUse") {
          throw new AppGraphqlError(
            "CONFLICT",
            FOOD_PRODUCT_IN_USE_MESSAGE[result.usage],
          );
        }
        requireChanged(result.status);
        return id;
      },
    }),
  );

  builder.mutationField("archiveFoodProduct", (t) =>
    t.field({
      type: SaveFoodProductPayload,
      description:
        "ごはん商品を保管庫に移す。プリセットに使われている商品は移せない（CONFLICT）。もう移してあれば、何もせずに成功する",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        const result = await archiveFoodProduct(ctx.user.id, id, ctx.env.DB);
        if (result === "usedInPreset") {
          throw new AppGraphqlError(
            "CONFLICT",
            FOOD_PRODUCT_ARCHIVE_IN_PRESET_MESSAGE,
          );
        }
        requireChanged(result);
        return { item: await requireFoodProduct(ctx, id) };
      },
    }),
  );

  builder.mutationField("restoreFoodProduct", (t) =>
    t.field({
      type: SaveFoodProductPayload,
      description:
        "ごはん商品を保管庫から戻す。もう戻してあれば、何もせずに成功する",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        if (!(await restoreFoodProduct(ctx.user.id, id, ctx.env.DB))) {
          throw notFoundError("商品");
        }
        return { item: await requireFoodProduct(ctx, id) };
      },
    }),
  );
}

/** 入力を、画面のフォームと同じ規則で確かめる。編集では今の商品を渡す（省略した項目は変えない） */
function parseFoodProductInput(
  { lifeStages, ...input }: { lifeStages?: readonly string[] | null },
  product?: FoodProduct,
) {
  if (product && isArchivedFoodProduct(product)) {
    throw new AppGraphqlError("CONFLICT", FOOD_PRODUCT_ARCHIVED_MESSAGE);
  }
  return parseGraphqlInput(
    foodProductFormSchema,
    // 対象のねこは配列のため、null は空の配列にして外す
    { ...input, lifeStages: lifeStages === null ? [] : lifeStages },
    product && toFoodProductFormValues(product),
  );
}
