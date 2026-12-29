import {
  createMemoLabel,
  deleteMemoLabel,
  type SaveMemoLabelResult,
  updateMemoLabel,
} from "@/application/memo-records/labelMutations";
import type { MemoLabelView } from "@/domain/entity/memoLabel";
import { memoLabelFormSchema } from "@/domain/memo-records/labelSchema";
import {
  MEMO_LABEL_DUPLICATE_NAME_ERROR,
  memoLabelInUseMessage,
} from "@/domain/memo-records/labels";
import { catRef } from "@/features/cats/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import {
  AppGraphqlError,
  invalidInputError,
  notFoundError,
  parseGraphqlInput,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import { householdRef } from "@/features/households/presentation/graphql";
import { requireHousehold } from "@/features/households/presentation/graphqlAccess";
import {
  countMemoRecordsByLabelIds,
  getMemoLabelForUser,
  listMemoLabelsByHouseholdIds,
  listMemoLabelsUsedByCats,
} from "@/infrastructure/memo-records/labelQueries";

/** メモのラベル。ログイン中のユーザーが所属する家のものだけを返す */
export const memoLabelRef = graphqlObjectRef<MemoLabelView>("MemoLabel");

const householdLabelsLoader = graphqlLoader<MemoLabelView[]>(
  (householdIds, _args, { env }) =>
    listMemoLabelsByHouseholdIds(householdIds, env.DB),
);

const usedLabelsLoader = graphqlLoader<MemoLabelView[]>(
  (catIds, _args, { env }) => listMemoLabelsUsedByCats(catIds, env.DB),
);

const memoCountLoader = graphqlLoader<number>((labelIds, _args, { env }) =>
  countMemoRecordsByLabelIds(labelIds, env.DB),
);

const NAME_DESCRIPTION =
  "30 文字以内。家の中で、ほかのラベルと同じ名前にはできない";

export function defineMemoLabelGraphql(builder: GraphqlBuilder) {
  builder.objectType(memoLabelRef(builder), {
    description:
      "メモに付けるラベル。家に属し、その家のどの猫のメモにも付けられる",
    fields: (t) => ({
      id: t.exposeID("id"),
      name: t.exposeString("name"),
      memoCount: t.int({
        description: "付いているメモの数。家のすべての猫の分を数える",
        resolve: async ({ id }, _args, ctx) =>
          (await memoCountLoader(ctx, null).load(id)) ?? 0,
      }),
    }),
  });

  builder.objectField(householdRef(builder), "memoLabels", (t) =>
    t.field({
      type: [memoLabelRef(builder)],
      description: "メモのラベル。作った順",
      resolve: async ({ id }, _args, ctx) =>
        (await householdLabelsLoader(ctx, null).load(id)) ?? [],
    }),
  );
  builder.objectField(catRef(builder), "usedMemoLabels", (t) =>
    t.field({
      type: [memoLabelRef(builder)],
      description:
        "この猫のメモに付いているラベル。作った順。メモを絞り込む選択肢に使う",
      resolve: async ({ id }, _args, ctx) =>
        (await usedLabelsLoader(ctx, null).load(id)) ?? [],
    }),
  );

  const CreateMemoLabelInput = builder.inputType("CreateMemoLabelInput", {
    fields: (t) => ({
      householdId: t.id({
        required: true,
        description: "ラベルを管理する家。登録した後は変えられない",
      }),
      name: t.string({ required: true, description: NAME_DESCRIPTION }),
    }),
  });
  const UpdateMemoLabelInput = builder.inputType("UpdateMemoLabelInput", {
    description: "省略した項目は変えない",
    fields: (t) => ({
      name: t.string({ description: NAME_DESCRIPTION }),
    }),
  });
  const SaveMemoLabelPayload = defineSavePayload(
    builder,
    "MemoLabel",
    memoLabelRef(builder),
    { field: "memoLabel" },
  );

  builder.mutationFields((t) => ({
    createMemoLabel: t.field({
      type: SaveMemoLabelPayload,
      directives: { api: {} },
      description: "家にメモのラベルを追加する",
      args: {
        input: t.arg({ type: CreateMemoLabelInput, required: true }),
      },
      resolve: async (_root, { input }, ctx) => {
        const { householdId, ...values } = input;
        const household = await requireHousehold(ctx, householdId);
        const id = requireSaved(
          await createMemoLabel(
            ctx.user.id,
            household.id,
            parseGraphqlInput(memoLabelFormSchema, values),
            ctx.env.DB,
          ),
        );
        return { item: await requireMemoLabel(ctx, id) };
      },
    }),
    updateMemoLabel: t.field({
      type: SaveMemoLabelPayload,
      directives: { api: {} },
      description: "メモのラベルを編集する。付いているメモの表示も変わる",
      args: {
        id: t.arg.id({ required: true }),
        input: t.arg({ type: UpdateMemoLabelInput, required: true }),
      },
      resolve: async (_root, { id, input }, ctx) => {
        const { name } = await requireMemoLabel(ctx, id);
        const data = parseGraphqlInput(memoLabelFormSchema, input, { name });
        requireSaved(await updateMemoLabel(ctx.user.id, id, data, ctx.env.DB));
        return { item: await requireMemoLabel(ctx, id) };
      },
    }),
    deleteMemoLabel: t.id({
      directives: { api: {} },
      description:
        "メモのラベルを削除し、その ID を返す。メモに付いているラベルは削除できず、CONFLICT になる",
      args: { id: t.arg.id({ required: true }) },
      resolve: async (_root, { id }, ctx) => {
        const result = await deleteMemoLabel(ctx.user.id, id, ctx.env.DB);
        if (result === "inUse") {
          throw new AppGraphqlError("CONFLICT", memoLabelInUseMessage());
        }
        if (result === "notFound") {
          throw notFoundError("ラベル");
        }
        return id;
      },
    }),
  }));
}

/** ログイン中のユーザーが所属する家のラベル。別の家のものは、存在しないものと区別しない */
async function requireMemoLabel(
  ctx: GraphqlContext,
  id: string,
): Promise<MemoLabelView> {
  const label = await getMemoLabelForUser(ctx.user.id, id, ctx.env.DB);
  if (!label) {
    throw notFoundError("ラベル");
  }
  return label;
}

/** 保存したラベルの ID を返す。保存できなければ、画面と同じ文言のエラーにする */
function requireSaved(saved: SaveMemoLabelResult): string {
  if ("id" in saved) {
    return saved.id;
  }
  // `notFound` は、確かめた後に家から外されたとき・ラベルが削除されたとき
  throw saved.failure === "duplicateName"
    ? invalidInputError({ name: [MEMO_LABEL_DUPLICATE_NAME_ERROR] })
    : notFoundError("ラベル");
}
