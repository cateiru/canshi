import {
  CAT_COAT_COLORS,
  CAT_NEUTER_STATUSES,
  type Cat,
  cats,
} from "@/db/schema";
import { mergeFormValues } from "@/features/external-access/presentation/operations/formValues";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlEnumValues } from "@/features/graphql/presentation/enumValues";
import {
  type GraphqlFieldErrors,
  invalidInputError,
  notFoundError,
  parseGraphqlInput,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { listCatsForUser } from "@/features/households/infrastructure/queries";
import {
  loadMediaAsset,
  mediaAssetRef,
} from "@/features/media/presentation/graphql";
import {
  createCatForUser,
  deleteCatForUser,
  markCatNeuteredForUser,
  memorializeCatForUser,
  restoreCatFromMemorialForUser,
  updateCatForUser,
} from "../application/mutations";
import { type CatValues, HOUSEHOLD_NOT_ALLOWED_ERROR } from "../domain/cat";
import { isMemorialCat, memorialFormSchema } from "../domain/memorial";
import type { ProfileImageChange } from "../domain/profileImageForm";
import type { BirthDatePrecision } from "../domain/schema";
import { applyProfileImageChange } from "../infrastructure/applyProfileImage";
import {
  parseCatForm,
  toBirthDateFormValues,
  toCatFormValues,
} from "./formValues";
import { requireCat, requireWritableCat } from "./graphqlAccess";

/** 猫。ログイン中のユーザーが参照できることを確かめた猫だけを返す */
export const catRef = graphqlObjectRef<Cat>("Cat");

const catLoader = graphqlLoader<Cat>(
  async (_ids, _args, { user, env }) =>
    new Map(
      (await listCatsForUser(user.id, env.DB)).map((cat) => [cat.id, cat]),
    ),
);

/** 記録・支出などに紐付いた猫を読む。ログイン中のユーザーが参照できない猫は含めない */
export async function loadCats(
  ctx: GraphqlContext,
  ids: readonly string[],
): Promise<Cat[]> {
  const loaded = await Promise.all(
    ids.map((id) => catLoader(ctx, null).load(id)),
  );
  return loaded.filter((cat) => cat !== undefined);
}

export function defineCatGraphql(builder: GraphqlBuilder) {
  const CatSexEnum = builder.enumType("CatSex", {
    description: "性別",
    values: graphqlEnumValues(cats.sex.enumValues),
  });

  const CatBirthDatePrecisionEnum = builder.enumType("CatBirthDatePrecision", {
    description:
      "生年月日のうち、わかっている範囲。YEAR・MONTH のとき、わからない部分は 1 月・1 日で補ってある",
    values: graphqlEnumValues(cats.birthDatePrecision.enumValues),
  });

  const CatNeuterStatusEnum = builder.enumType("CatNeuterStatus", {
    description: "避妊・去勢手術の状況",
    values: graphqlEnumValues(CAT_NEUTER_STATUSES),
  });

  const CatCoatColorEnum = builder.enumType("CatCoatColor", {
    description: "毛色（ベース色）",
    values: graphqlEnumValues(CAT_COAT_COLORS),
  });

  builder.objectType(catRef(builder), {
    description: "ねこ",
    fields: (t) => ({
      id: t.exposeID("id"),
      name: t.exposeString("name"),
      sex: t.expose("sex", { type: CatSexEnum }),
      birthDate: t.expose("birthDate", { type: "LocalDate", nullable: true }),
      birthDatePrecision: t.expose("birthDatePrecision", {
        type: CatBirthDatePrecisionEnum,
      }),
      breed: t.exposeString("breed", { nullable: true, description: "猫種" }),
      adoptedAt: t.expose("adoptedAt", {
        type: "LocalDate",
        nullable: true,
        description: "お迎え日",
      }),
      neuterStatus: t.expose("neuterStatus", {
        type: CatNeuterStatusEnum,
        nullable: true,
      }),
      coatColor: t.expose("coatColor", {
        type: CatCoatColorEnum,
        nullable: true,
      }),
      memorialDate: t.expose("memorialDate", {
        type: "LocalDate",
        nullable: true,
        description:
          "メモリーへ移した日。null でなければ、記録やプロフィールを変更できない",
      }),
      profileImage: t.field({
        type: mediaAssetRef(builder),
        nullable: true,
        description: "プロフィール画像（正方形）",
        resolve: (cat, _args, ctx) =>
          loadMediaAsset(ctx, cat.profileMediaAssetId),
      }),
    }),
  });

  builder.queryField("cats", (t) =>
    t.field({
      type: [catRef(builder)],
      description:
        "ログイン中のユーザーが参照できる（所属する家の）ねこ。新しく登録した順",
      resolve: (_root, _args, { user, env }) =>
        listCatsForUser(user.id, env.DB),
    }),
  );

  builder.queryField("cat", (t) =>
    t.field({
      type: catRef(builder),
      nullable: true,
      description:
        "ねこ 1 匹。存在しない・参照できないときは、どちらも NOT_FOUND",
      args: { id: t.arg.id({ required: true }) },
      resolve: (_root, { id }, ctx) => requireCat(ctx, id),
    }),
  );

  const birthDateDescription =
    "生年月日。birthDatePrecision が YEAR・MONTH のとき、わからない月・日は 01 にする（例：2020 年 5 月生まれなら 2020-05-01）";
  const CreateCatInput = builder.inputType("CreateCatInput", {
    fields: (t) => ({
      householdId: t.id({
        required: true,
        description: "ねこを飼う家。登録した後は変えられない",
      }),
      name: t.string({ required: true, description: "50 文字以内" }),
      sex: t.field({ type: CatSexEnum, required: true }),
      birthDate: t.field({
        type: "LocalDate",
        description: birthDateDescription,
      }),
      birthDatePrecision: t.field({
        type: CatBirthDatePrecisionEnum,
        description: "省略すると DAY",
      }),
      breed: t.string({ description: "猫種。50 文字以内" }),
      adoptedAt: t.field({ type: "LocalDate", description: "お迎え日" }),
      neuterStatus: t.field({ type: CatNeuterStatusEnum }),
      coatColor: t.field({ type: CatCoatColorEnum }),
    }),
  });
  const UpdateCatInput = builder.inputType("UpdateCatInput", {
    description:
      "省略した項目は変えない。null を指定すると空にする（空にできる項目だけ）",
    fields: (t) => ({
      name: t.string({ description: "50 文字以内" }),
      sex: t.field({ type: CatSexEnum }),
      birthDate: t.field({
        type: "LocalDate",
        description: birthDateDescription,
      }),
      birthDatePrecision: t.field({ type: CatBirthDatePrecisionEnum }),
      breed: t.string({ description: "猫種。50 文字以内" }),
      adoptedAt: t.field({ type: "LocalDate", description: "お迎え日" }),
      neuterStatus: t.field({ type: CatNeuterStatusEnum }),
      coatColor: t.field({ type: CatCoatColorEnum }),
      profileImageId: t.id({
        description:
          "プロフィール画像。正方形に切り抜いてアップロードした下書きの ID（POST /api/media/uploads の応答の ID）。null を指定すると画像を外す",
      }),
    }),
  });

  const SaveCatPayload = defineSavePayload(builder, "Cat", catRef(builder), {
    field: "cat",
    hasMedia: true,
  });

  builder.mutationField("createCat", (t) =>
    t.field({
      type: SaveCatPayload,
      description: "ねこを登録する。所属する家にだけ登録できる",
      args: { input: t.arg({ type: CreateCatInput, required: true }) },
      resolve: async (_root, { input: { householdId, ...input } }, ctx) => {
        const id = await createCatForUser(
          ctx.user.id,
          { ...parseCatInput(input), householdId },
          ctx.env.DB,
        );
        if (!id) {
          throw invalidInputError({
            householdId: [HOUSEHOLD_NOT_ALLOWED_ERROR],
          });
        }
        return { item: await requireCat(ctx, id) };
      },
    }),
  );

  builder.mutationField("updateCat", (t) =>
    t.field({
      type: SaveCatPayload,
      description: "ねこのプロフィールを編集する。飼う家は変えられない",
      args: {
        id: t.arg.id({ required: true }),
        input: t.arg({ type: UpdateCatInput, required: true }),
      },
      resolve: async (_root, { id, input }, ctx) => {
        const { profileImageId, ...profile } = input;
        const cat = await requireWritableCat(ctx, id);
        requireSaved(
          await updateCatForUser(
            cat.id,
            ctx.user.id,
            parseCatInput(profile, cat),
            ctx.env.DB,
          ),
        );
        const mediaError = await applyProfileImageChange(
          cat.id,
          toProfileImageChange(profileImageId),
          ctx.user.id,
          ctx.env,
        );
        return { item: await requireCat(ctx, cat.id), mediaError };
      },
    }),
  );

  builder.mutationField("markCatNeutered", (t) =>
    t.field({
      type: SaveCatPayload,
      description:
        "避妊・去勢手術の状況を「済」にする。避妊・去勢の通院記録を追加した後の確認に使う",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        const cat = await requireWritableCat(ctx, id);
        requireSaved(
          await markCatNeuteredForUser(cat.id, ctx.user.id, ctx.env.DB),
        );
        return { item: await requireCat(ctx, cat.id) };
      },
    }),
  );

  builder.mutationField("memorializeCat", (t) =>
    t.field({
      type: SaveCatPayload,
      description:
        "ねこをメモリーへ移す。まだ終わっていない通知を閉じ、AI との接続からの書き込みの許可を外す。もう移してあれば、何もせずに今のねこを返す",
      args: {
        id: t.arg.id({ required: true }),
        memorialDate: t.arg({
          type: "LocalDate",
          required: true,
          description:
            "メモリーへ移した日。今日（日本時間）以前で、生年月日・お迎え日より前にはできない",
        }),
      },
      resolve: async (_root, { id, memorialDate }, ctx) => {
        const cat = await requireCat(ctx, id);
        if (isMemorialCat(cat)) {
          return { item: cat };
        }
        const parsed = parseGraphqlInput(memorialFormSchema(cat), {
          memorialDate,
        });
        requireSaved(
          await memorializeCatForUser(
            cat.id,
            ctx.user.id,
            parsed.memorialDate,
            ctx.env.DB,
          ),
        );
        return { item: await requireCat(ctx, cat.id) };
      },
    }),
  );

  builder.mutationField("restoreCatFromMemorial", (t) =>
    t.field({
      type: SaveCatPayload,
      description:
        "メモリーへ移したねこを元に戻す。閉じた通知と、外した AI との接続の許可は戻らない。もう戻してあれば、何もせずに今のねこを返す",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        const cat = await requireCat(ctx, id);
        if (!isMemorialCat(cat)) {
          return { item: cat };
        }
        requireSaved(
          await restoreCatFromMemorialForUser(cat.id, ctx.user.id, ctx.env.DB),
        );
        return { item: await requireCat(ctx, cat.id) };
      },
    }),
  );

  builder.mutationField("deleteCat", (t) =>
    t.id({
      description:
        "ねこを、記録・写真・通知ごと削除し、その ID を返す。支出の記録は残し、このねこの関連だけを外す。元に戻せない",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        const cat = await requireCat(ctx, id);
        await deleteCatForUser(ctx.user.id, cat.id, ctx.env);
        return cat.id;
      },
    }),
  );
}

/** 保存の直前に家から外された・ほかの人が猫を削除したとき */
function requireSaved(saved: boolean) {
  if (!saved) {
    throw notFoundError("ねこ");
  }
}

type CatInput = Record<string, unknown> & {
  birthDate?: string | null;
  birthDatePrecision?: BirthDatePrecision | null;
};

/**
 * 入力を、画面のフォームと同じ規則で確かめる。編集では `cat` に今の猫を渡す（省略した項目は変えない）。
 * フォームは生年月日を年・月の入力欄に分けて送ることがあるため、分けた値のエラーは `birthDate` にまとめる
 */
function parseCatInput(
  { birthDate, birthDatePrecision, ...input }: CatInput,
  cat?: Cat,
): CatValues {
  const birthDateValues = toBirthDateFormValues(
    birthDate === undefined ? (cat?.birthDate ?? null) : birthDate,
    birthDatePrecision ?? cat?.birthDatePrecision ?? "day",
  );
  if (!birthDateValues) {
    throw invalidInputError({
      birthDate: ["生年月日の形式が正しくありません"],
    });
  }
  const parsed = parseCatForm({
    ...mergeFormValues(cat ? toCatFormValues(cat) : {}, input),
    ...birthDateValues,
  });
  if (parsed.success) {
    return parsed.data;
  }
  const { birthYear, birthMonth, ...fieldErrors } = parsed.fieldErrors;
  const birthDateErrors = [
    ...(fieldErrors.birthDate ?? []),
    ...(birthYear ?? []),
    ...(birthMonth ?? []),
  ];
  throw invalidInputError({
    ...fieldErrors,
    ...(birthDateErrors.length > 0 && { birthDate: birthDateErrors }),
  } as GraphqlFieldErrors);
}

/** 省略なら変えず、null なら外し、ID ならその画像にする */
function toProfileImageChange(
  assetId: string | null | undefined,
): ProfileImageChange {
  if (assetId === undefined) {
    return { type: "keep" };
  }
  return assetId === null ? { type: "remove" } : { type: "set", assetId };
}
