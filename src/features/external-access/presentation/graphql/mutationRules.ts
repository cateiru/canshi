import type { ExpenseRecord } from "@/db/schema";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { EXPENSE_MEDIA_TYPE } from "@/features/expenses/domain/media";
import { listCatIdsByExpenseRecords } from "@/features/expenses/infrastructure/queries";
import { getFeedingPresetRowForUser } from "@/features/feeding-presets/infrastructure/queries";
import { getFeedingScheduleForUser } from "@/features/feeding-schedules/infrastructure/queries";
import { getFoodProductForUser } from "@/features/food-products/infrastructure/queries";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import {
  invalidInputError,
  memorialCatError,
  notFoundError,
} from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import type {
  FieldRequest,
  FieldRestriction,
} from "@/features/graphql/presentation/restriction";
import type { SaveResult } from "@/features/graphql/presentation/savePayload";
import type { MediaRecordType } from "@/features/media/domain/recordTypes";
import { listMediaAssetsByRecord } from "@/features/media/infrastructure/queries";
import {
  getMemoLabelForUser,
  listMemoLabelsByHouseholdIds,
} from "@/features/memo-records/infrastructure/labelQueries";
import type {
  HouseholdOperation,
  PermissionRecordType,
} from "../../domain/permissionRules";
import {
  accessOf,
  canOperateHousehold,
  canReadRecord,
  canWriteRecord,
  isHouseholdVisible,
  RECORD_LABEL,
  requireHouseholdOperation,
  requireVisibleCat,
  requireWritableRecord,
} from "./access";

/*
 * 外部接続の API（GraphQL）の書き込みの決まり。保存を始める前に、送られた ID のすべてを確かめる
 */

type CatRecordArgs = { catId: string; id: string };
type MediaInput = { mediaAssetIds?: readonly string[] | null };

/** 猫の記録の追加 */
export function createsRecord(type: PermissionRecordType): FieldRestriction {
  return {
    check: ({ args, ctx }: FieldRequest<unknown, CatRecordArgs>) => {
      requireWritableRecord(ctx, args.catId, type);
      return undefined;
    },
  };
}

/** 猫の記録の編集。写真・動画を添付できる記録では `mediaType` を渡す */
export function updatesRecord(
  type: PermissionRecordType,
  mediaType?: MediaRecordType,
): FieldRestriction {
  return {
    check: async ({
      args,
      ctx,
    }: FieldRequest<unknown, CatRecordArgs & { input: MediaInput }>) => {
      requireWritableRecord(ctx, args.catId, type);
      if (mediaType) {
        await requireKeepingMedia(ctx, mediaType, args.id, args.input);
      }
      return undefined;
    },
  };
}

const KEEP_MEDIA_MESSAGE =
  "API からは、写真・動画を削除できません。もう付いているものの ID も、すべて含めてください";

/**
 * 編集の `mediaAssetIds` に、もう付いている写真・動画がすべて入っていることを確かめる。画面と同じく、含めなかったものは
 * 削除されるため、削除を許可していない外部接続からは断る
 */
async function requireKeepingMedia(
  ctx: GraphqlContext,
  mediaType: MediaRecordType,
  recordId: string,
  { mediaAssetIds }: MediaInput,
): Promise<void> {
  if (mediaAssetIds === undefined) {
    return;
  }
  const attached = await listMediaAssetsByRecord(
    mediaType,
    recordId,
    ctx.env.DB,
  );
  if (attached.some(({ id }) => !mediaAssetIds?.includes(id))) {
    throw invalidInputError({ mediaAssetIds: [KEEP_MEDIA_MESSAGE] });
  }
}

type MemoLabelsInput = {
  labels?: readonly { id?: string | null; name: string }[] | null;
};

/**
 * メモに、まだ家にないラベルを付けようとしたら、ラベルの追加も許可していることを確かめる。
 * 画面と同じく、ないラベルは作って付けるため
 */
export async function requireMemoLabelsAllowed(
  ctx: GraphqlContext,
  catId: string,
  { labels }: MemoLabelsInput,
): Promise<void> {
  const { householdId } = requireVisibleCat(ctx, catId);
  if (!labels?.length || householdId === null) {
    return;
  }
  const saved =
    (await listMemoLabelsByHouseholdIds([householdId], ctx.env.DB)).get(
      householdId,
    ) ?? [];
  const isSaved = (label: { id?: string | null; name: string }) =>
    saved.some(({ id, name }) => id === label.id || name === label.name);
  if (!labels.every(isSaved)) {
    requireHouseholdOperation(ctx, householdId, "memoLabel:create");
  }
}

/** メモの追加・編集 */
export function savesMemo(save: FieldRestriction): FieldRestriction {
  return {
    check: async (
      request: FieldRequest<
        unknown,
        CatRecordArgs & { input: MemoLabelsInput }
      >,
    ) => {
      const { args, ctx } = request;
      await save.check?.(request as FieldRequest<never, never>);
      await requireMemoLabelsAllowed(ctx, args.catId, args.input);
      return undefined;
    },
  };
}

const expenseCatIdsLoader = graphqlLoader<string[]>((ids, _args, { env }) =>
  listCatIdsByExpenseRecords([...new Set(ids)], env.DB),
);

async function loadExpenseCatIds(
  ctx: GraphqlContext,
  id: string,
): Promise<string[]> {
  return (await expenseCatIdsLoader(ctx, null).load(id)) ?? [];
}

/** 支出は家に属するため、支出を読める猫が関連しているものだけを見せる */
export async function isExpenseVisible(
  { id }: Pick<ExpenseRecord, "id">,
  ctx: GraphqlContext,
): Promise<boolean> {
  return (await loadExpenseCatIds(ctx, id)).some((catId) =>
    canReadRecord(ctx, catId, "expense"),
  );
}

const EXPENSE_CATS_MESSAGE = "関連するねこを 1 匹以上指定してください";

type ExpenseInput = MediaInput & { catIds?: readonly string[] | null };

/** 支出の追加。関連する猫のすべてに、支出を書き込めるときに限る */
export const createsExpense: FieldRestriction = {
  check: ({
    args,
    ctx,
  }: FieldRequest<
    unknown,
    { input: ExpenseInput & { householdId: string } }
  >) => {
    const { householdId, catIds } = args.input;
    if (!isHouseholdVisible(ctx, householdId)) {
      throw notFoundError("家");
    }
    if (!catIds?.length) {
      throw invalidInputError({ catIds: [EXPENSE_CATS_MESSAGE] });
    }
    for (const catId of catIds) {
      requireWritableRecord(ctx, catId, "expense");
    }
    return undefined;
  },
};

/**
 * 支出の編集。もう関連している猫のどれかに、支出を書き込めるときに限る。関連する猫を変えるときは、書き込めない猫を
 * 足せず、外すこともできない（指定になくても残す）
 */
export const updatesExpense: FieldRestriction = {
  check: async ({
    args,
    ctx,
  }: FieldRequest<unknown, { id: string; input: ExpenseInput }>) => {
    const current = await loadExpenseCatIds(ctx, args.id);
    const readable = current.filter((catId) =>
      canReadRecord(ctx, catId, "expense"),
    );
    if (readable.length === 0) {
      throw notFoundError(RECORD_LABEL.expense);
    }
    const canWrite = (catId: string) => canWriteRecord(ctx, catId, "expense");
    if (!readable.some(canWrite)) {
      requireWritableRecord(ctx, readable[0], "expense");
    }
    await requireKeepingMedia(ctx, EXPENSE_MEDIA_TYPE, args.id, args.input);
    const { catIds } = args.input;
    if (catIds === undefined) {
      return undefined;
    }
    if (!catIds?.some(canWrite)) {
      throw invalidInputError({ catIds: [EXPENSE_CATS_MESSAGE] });
    }
    for (const catId of catIds) {
      if (!readable.includes(catId)) {
        requireWritableRecord(ctx, catId, "expense");
      }
    }
    const kept = current.filter((catId) => !canWrite(catId));
    return {
      ...args,
      input: { ...args.input, catIds: [...new Set([...catIds, ...kept])] },
    };
  },
};

/** 家に属するもの（商品など）の、ID からの読み方 */
const HOUSEHOLD_ITEMS = {
  foodProduct: { label: "商品", find: getFoodProductForUser },
  feedingPreset: { label: "プリセット", find: getFeedingPresetRowForUser },
  feedingSchedule: { label: "ごはんの時間", find: getFeedingScheduleForUser },
  memoLabel: { label: "ラベル", find: getMemoLabelForUser },
} satisfies Record<
  string,
  {
    label: string;
    find: (
      userId: string,
      id: string,
      d1: D1Database,
    ) => Promise<{ householdId: string | null } | null>;
  }
>;

export type HouseholdItem = keyof typeof HOUSEHOLD_ITEMS;

/** 家に属するものを ID で指定する読み取り・編集・削除 */
export function usesHouseholdItem(
  item: HouseholdItem,
  action: "read" | "update" | "delete",
): FieldRestriction {
  const { label, find } = HOUSEHOLD_ITEMS[item];
  return {
    check: async ({ args, ctx }: FieldRequest<unknown, { id: string }>) => {
      const found = await find(ctx.user.id, args.id, ctx.env.DB);
      if (!found?.householdId || !isHouseholdVisible(ctx, found.householdId)) {
        throw notFoundError(label);
      }
      // 商品は削除を公開していないため、操作の組み合わせは表（`HOUSEHOLD_OPERATIONS`）にあるものだけになる
      requireHouseholdOperation(
        ctx,
        found.householdId,
        `${item}:${action}` as HouseholdOperation,
      );
      // ラベルは家を持たずに返すため、読んでよいかをここで決めておく
      if (canOperateHousehold(ctx, found.householdId, `${item}:read`)) {
        accessOf(ctx).grantedIds.add(args.id);
      }
      return undefined;
    },
  };
}

/** 家に属するもの・猫の追加。追加したものは、読み取りを許可していなくても結果として返す */
export function createsInHousehold(
  operation: HouseholdOperation,
): FieldRestriction {
  return {
    check: ({
      args,
      ctx,
    }: FieldRequest<unknown, { input: { householdId: string } }>) => {
      requireHouseholdOperation(ctx, args.input.householdId, operation);
      return undefined;
    },
    transform: (result: SaveResult<{ id: string }>, { ctx }: FieldRequest) => {
      accessOf(ctx).grantedIds.add(result.item.id);
      return result;
    },
  };
}

/** 引数の家についての操作。家の ID を入れる引数の名前を渡す */
export function operatesHousehold<Name extends string>(
  argument: Name,
  operation: HouseholdOperation,
): FieldRestriction {
  return {
    check: ({ args, ctx }: FieldRequest<unknown, Record<Name, string>>) => {
      requireHouseholdOperation(ctx, args[argument], operation);
      return undefined;
    },
  };
}

/** 引数の猫についての、家ごとの操作（プロフィール・通知の設定の編集） */
export function operatesCat<Name extends string>(
  argument: Name,
  operation: HouseholdOperation,
): FieldRestriction {
  return {
    check: ({ args, ctx }: FieldRequest<unknown, Record<Name, string>>) => {
      const cat = requireVisibleCat(ctx, args[argument]);
      if (isMemorialCat(cat)) {
        throw memorialCatError();
      }
      requireHouseholdOperation(ctx, cat.householdId as string, operation);
      return undefined;
    },
  };
}
