import { addCatalogFoodProductToHousehold } from "@/application/catalog-food-products/mutations";
import type {
  CatalogFoodProduct,
  CatalogPackageSize,
  FoodProduct,
} from "@/db/schema";
import { CATALOG_FOOD_PRODUCT_MEDIA_TYPE } from "@/domain/catalog-food-products/media";
import { catalogPackageSizes } from "@/domain/catalog-food-products/packageSizes";
import {
  CATALOG_SEARCH_LIMIT,
  parseCatalogSearchParams,
} from "@/domain/catalog-food-products/search";
import {
  foodProductEnums,
  foodProductRef,
  requireFoodProduct,
  saveFoodProductPayload,
} from "@/features/food-products/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  AppGraphqlError,
  invalidInputError,
  notFoundError,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { recordImageField } from "@/features/media/presentation/graphql";
import {
  getCatalogFoodProduct,
  searchCatalogFoodProducts,
} from "@/infrastructure/catalog-food-products/queries";
import { listFoodProductsAddedFromCatalog } from "@/infrastructure/food-products/queries";
import { ADD_CATALOG_FOOD_PRODUCT_ERROR } from "./labels";

/** 共通のごはん商品。ログインしていれば誰でも読める */
export const catalogFoodProductRef =
  graphqlObjectRef<CatalogFoodProduct>("CatalogFoodProduct");

const packageSizeRef =
  graphqlObjectRef<CatalogPackageSize>("CatalogPackageSize");

const searchResultRef = graphqlObjectRef<{
  items: CatalogFoodProduct[];
  hasMore: boolean;
}>("CatalogFoodProductSearchResult");

const addedProductsLoader = graphqlLoader<FoodProduct[]>(
  (ids, _args, { user, env }) =>
    listFoodProductsAddedFromCatalog(user.id, ids, env.DB),
);

/** 1 つの商品の内容量の候補・追加した家の数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_PER_PRODUCT = 3;

/** 共通のごはん商品の検索と、家への追加を足す。登録・編集は管理画面と AI との接続で行う */
export function defineCatalogFoodProductGraphql(builder: GraphqlBuilder) {
  const enums = foodProductEnums(builder);

  builder.objectType(packageSizeRef(builder), {
    description: "共通のごはん商品の内容量の候補",
    fields: (t) => ({
      amountG: t.exposeFloat("amountG", {
        description:
          "内容量（商品の amountUnit の単位）。unit があれば 1 単位あたり、なければ商品全体",
      }),
      unit: t.exposeString("unit", {
        nullable: true,
        description: "内容量の単位（「本」「袋」など）",
      }),
    }),
  });

  builder.objectType(catalogFoodProductRef(builder), {
    description:
      "共通のごはん商品。家に追加すると、内容を写した家のごはん商品ができる。その後の変更は、互いに反映されない",
    fields: (t) => ({
      id: t.exposeID("id"),
      name: t.exposeString("name"),
      manufacturer: t.exposeString("manufacturer", {
        nullable: true,
        description: "メーカー名",
      }),
      amountUnit: t.expose("amountUnit", { type: enums.amountUnit }),
      kcalPer100g: t.exposeFloat("kcalPer100g", {
        description: "100g（amountUnit が ML なら 100ml）あたりのカロリー",
      }),
      packageSizes: t.field({
        type: [packageSizeRef(builder)],
        description: "内容量の候補。家に追加するときに 1 つ選ぶ",
        complexity: { field: 1, multiplier: TYPICAL_PER_PRODUCT },
        resolve: (product) => catalogPackageSizes(product),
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
      image: t.field(
        recordImageField(builder, CATALOG_FOOD_PRODUCT_MEDIA_TYPE),
      ),
      addedFoodProducts: t.field({
        type: [foodProductRef(builder)],
        description:
          "この商品から追加した、ログイン中のユーザーが所属する家のごはん商品（保管庫の商品も含む）。1 つの家には 1 件だけ追加できる",
        complexity: { field: 1, multiplier: TYPICAL_PER_PRODUCT },
        resolve: async ({ id }, _args, ctx) =>
          (await addedProductsLoader(ctx, null).load(id)) ?? [],
      }),
    }),
  });

  builder.objectType(searchResultRef(builder), {
    fields: (t) => ({
      items: t.field({
        type: [catalogFoodProductRef(builder)],
        description: "メーカー名・商品名の順",
        complexity: { field: 1, multiplier: CATALOG_SEARCH_LIMIT },
        resolve: ({ items }) => items,
      }),
      hasMore: t.exposeBoolean("hasMore", {
        description: `${CATALOG_SEARCH_LIMIT} 件より多く見つかったか。続きは読めないため、条件を絞り込む`,
      }),
    }),
  });

  const CatalogFoodProductFilter = builder.inputType(
    "CatalogFoodProductFilter",
    {
      description: "省略した条件では絞り込まない",
      fields: (t) => ({
        keyword: t.string({
          description:
            "商品名・メーカー名・別の呼び方のどれかに含まれる語。空白で区切ると、すべての語を含む商品に絞る",
        }),
        manufacturer: t.string({ description: "メーカー名に含まれる文字" }),
        textureType: t.field({ type: enums.textureType }),
        nutritionType: t.field({ type: enums.nutritionType }),
        lifeStage: t.field({ type: enums.lifeStage }),
        targetBreed: t.string({ description: "対象の猫種（完全に一致）" }),
      }),
    },
  );

  builder.queryField("searchCatalogFoodProducts", (t) =>
    t.field({
      type: searchResultRef(builder),
      directives: { api: {} },
      description: `共通のごはん商品を検索する。${CATALOG_SEARCH_LIMIT} 件まで返す`,
      args: { filter: t.arg({ type: CatalogFoodProductFilter }) },
      resolve: (_root, { filter }, { env }) =>
        searchCatalogFoodProducts(
          parseCatalogSearchParams({
            q: filter?.keyword ?? undefined,
            manufacturer: filter?.manufacturer ?? undefined,
            textureType: filter?.textureType ?? undefined,
            nutritionType: filter?.nutritionType ?? undefined,
            lifeStage: filter?.lifeStage ?? undefined,
            targetBreed: filter?.targetBreed ?? undefined,
          }),
          env.DB,
        ),
    }),
  );

  builder.queryField("catalogFoodProduct", (t) =>
    t.field({
      type: catalogFoodProductRef(builder),
      directives: { api: {} },
      nullable: true,
      description: "共通のごはん商品 1 件。存在しないときは NOT_FOUND",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, { env }) => {
        const product = await getCatalogFoodProduct(id, env.DB);
        if (!product) {
          throw notFoundError("商品");
        }
        return product;
      },
    }),
  );

  const AddCatalogFoodProductInput = builder.inputType(
    "AddCatalogFoodProductInput",
    {
      fields: (t) => ({
        householdId: t.id({ required: true, description: "追加する家" }),
        packageAmountG: t.float({
          required: true,
          description:
            "選んだ内容量の候補（CatalogFoodProduct.packageSizes）の amountG",
        }),
        packageUnit: t.string({
          description: "選んだ内容量の候補の unit。null なら省略してよい",
        }),
      }),
    },
  );

  builder.mutationField("addCatalogFoodProduct", (t) =>
    t.field({
      type: saveFoodProductPayload(builder),
      description:
        "共通のごはん商品の内容と画像を写して、家のごはん商品を追加する。もう追加してあれば、追加せずにその商品を返す。追加した商品が保管庫にあるときは CONFLICT。画像だけを写せなかったときは mediaError に理由を入れ、商品の編集から登録し直せる",
      args: {
        id: t.arg.id({ required: true, description: "共通のごはん商品" }),
        input: t.arg({ type: AddCatalogFoodProductInput, required: true }),
      },
      resolve: async (_root, { id, input }, ctx) => {
        const result = await addCatalogFoodProductToHousehold(
          ctx.user.id,
          input.householdId,
          id,
          { amountG: input.packageAmountG, unit: input.packageUnit ?? null },
          ctx.env,
        );
        if ("foodProductId" in result) {
          return {
            item: await requireFoodProduct(ctx, result.foodProductId),
            mediaError: result.mediaError,
          };
        }
        const message = ADD_CATALOG_FOOD_PRODUCT_ERROR[result.failure];
        switch (result.failure) {
          case "archived":
            throw new AppGraphqlError("CONFLICT", message);
          case "packageSizeNotFound":
            throw invalidInputError({ packageAmountG: [message] });
          case "notFound":
            throw new AppGraphqlError("NOT_FOUND", message);
        }
      },
    }),
  );
}
