import type { Cat, User } from "@/db/schema";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import {
  AppGraphqlError,
  memorialCatError,
  notFoundError,
} from "@/features/graphql/presentation/errors";
import {
  listCatsForUser,
  listHouseholdsForUser,
} from "@/features/households/infrastructure/queries";
import {
  type AccessPermissions,
  allowedRecordTypes,
  allowedWriteRecordTypes,
  type CatalogOperation,
  type HouseholdOperation,
  isCatAllowed,
  isCatalogOperationAllowed,
  isHouseholdAllowed,
  isHouseholdOperationAllowed,
  type PermissionRecordType,
} from "../../domain/permissionRules";
import {
  type OperationCaller,
  operationNotAllowedError,
} from "../operations/context";

/*
 * 外部接続の API（GraphQL）で、トークンに許可した範囲を確かめる。何をどれで確かめるかは `./restriction.ts` の表に書く。
 *
 * 許可していない猫・家は、存在しない猫・家と区別しない（NOT_FOUND）。猫・家を許可していて、記録の種類や操作だけを
 * 許可していないときは、許可する方法を添えて断る（FORBIDDEN）
 */

/** 記録の種類の名前。見つからないときの文言は、画面のリゾルバーと同じになるようにそろえる */
export const RECORD_LABEL: Record<PermissionRecordType, string> = {
  feeding: "ごはんの記録",
  poop: "うんちの記録",
  weight: "体重の記録",
  vomit: "嘔吐の記録",
  water: "飲水の記録",
  shampoo: "シャンプーの記録",
  brushing: "ブラッシングの記録",
  cleaning: "掃除の記録",
  symptom: "症状の記録",
  medicationDose: "投薬実績",
  hospitalVisit: "通院の記録",
  expense: "支出記録",
  memo: "メモ",
};

/** リクエストごとに 1 回だけ求める、トークンで使える範囲 */
export interface ExternalGraphqlAccess {
  permissions: AccessPermissions;
  caller: OperationCaller;
  /** 所属していて、読み取りも許可している家の名前 */
  householdNames: ReadonlyMap<string, string>;
  /** 参照できて、読み取りも許可している猫 */
  cats: ReadonlyMap<string, Cat>;
  /**
   * このリクエストの中で、読んでよいと確かめたものの ID。追加したばかりのものは、読み取りを許可していなくても
   * 結果として返す（中身は、送ってきたものと同じため）
   */
  grantedIds: Set<string>;
}

export async function loadExternalGraphqlAccess(
  user: Pick<User, "id">,
  permissions: AccessPermissions,
  caller: OperationCaller,
  d1: D1Database,
): Promise<ExternalGraphqlAccess> {
  const [households, cats] = await Promise.all([
    listHouseholdsForUser(user.id, d1),
    listCatsForUser(user.id, d1),
  ]);
  return {
    permissions,
    caller,
    householdNames: new Map(
      households
        .filter(({ id }) => isHouseholdAllowed(permissions, id))
        .map(({ id, name }) => [id, name]),
    ),
    cats: new Map(
      cats
        .filter((cat) => isCatAllowed(permissions, cat))
        .map((cat) => [cat.id, cat]),
    ),
    grantedIds: new Set(),
  };
}

/** 範囲だけを確かめるときに要るもの。GraphQL の外（ファイルのアップロード）でも使う */
type AccessContext = Pick<GraphqlContext, "access">;

export function accessOf({ access }: AccessContext): ExternalGraphqlAccess {
  // 範囲を渡し忘れたときに、確認なしで通さない
  if (!access) {
    throw new Error("許可する範囲のないリクエストです");
  }
  return access;
}

export function isHouseholdVisible(ctx: AccessContext, householdId: string) {
  return accessOf(ctx).householdNames.has(householdId);
}

export function isCatVisible(ctx: GraphqlContext, catId: string) {
  const { cats, grantedIds } = accessOf(ctx);
  return cats.has(catId) || grantedIds.has(catId);
}

export function canReadRecord(
  ctx: GraphqlContext,
  catId: string,
  type: PermissionRecordType,
): boolean {
  const { cats, permissions } = accessOf(ctx);
  return (
    cats.has(catId) && allowedRecordTypes(permissions, catId).includes(type)
  );
}

/** 記録を書き込めるか。メモリーへ移した猫には書き込めない */
export function canWriteRecord(
  ctx: AccessContext,
  catId: string,
  type: PermissionRecordType,
): boolean {
  const { cats, permissions } = accessOf(ctx);
  const cat = cats.get(catId);
  return (
    cat !== undefined &&
    !isMemorialCat(cat) &&
    allowedWriteRecordTypes(permissions, catId).includes(type)
  );
}

export function canOperateHousehold(
  ctx: AccessContext,
  householdId: string | null,
  operation: HouseholdOperation,
): boolean {
  return (
    householdId !== null &&
    isHouseholdVisible(ctx, householdId) &&
    isHouseholdOperationAllowed(
      accessOf(ctx).permissions,
      householdId,
      operation,
    )
  );
}

export function requireVisibleCat(ctx: GraphqlContext, catId: string): Cat {
  const cat = accessOf(ctx).cats.get(catId);
  if (!cat) {
    throw notFoundError("ねこ");
  }
  return cat;
}

export function requireReadableRecord(
  ctx: GraphqlContext,
  catId: string,
  type: PermissionRecordType,
): void {
  // 追加したばかりの猫も、記録は、許可し直すまで読めない
  if (!isCatVisible(ctx, catId)) {
    throw notFoundError("ねこ");
  }
  if (!canReadRecord(ctx, catId, type)) {
    throw recordNotAllowedError(ctx, type, "読み取り");
  }
}

export function requireWritableRecord(
  ctx: GraphqlContext,
  catId: string,
  type: PermissionRecordType,
): Cat {
  const cat = requireVisibleCat(ctx, catId);
  if (isMemorialCat(cat)) {
    throw memorialCatError();
  }
  if (!canWriteRecord(ctx, catId, type)) {
    throw recordNotAllowedError(ctx, type, "書き込み");
  }
  return cat;
}

export function requireHouseholdOperation(
  ctx: GraphqlContext,
  householdId: string,
  operation: HouseholdOperation,
): void {
  const { householdNames, caller } = accessOf(ctx);
  const householdName = householdNames.get(householdId);
  if (householdName === undefined) {
    throw notFoundError("家");
  }
  if (!canOperateHousehold(ctx, householdId, operation)) {
    throw forbiddenError(
      operationNotAllowedError(caller, operation, householdName).message,
    );
  }
}

/** 共通のごはん商品の操作。トークンに許可していて、トークンを発行したユーザーが今も管理者のときに限る */
export function requireCatalogOperation(
  ctx: GraphqlContext,
  operation: CatalogOperation,
): void {
  const { permissions, caller } = accessOf(ctx);
  if (!isCatalogOperationAllowed(permissions, ctx.user.role, operation)) {
    throw forbiddenError(operationNotAllowedError(caller, operation).message);
  }
}

function recordNotAllowedError(
  ctx: GraphqlContext,
  type: PermissionRecordType,
  action: "読み取り" | "書き込み",
) {
  const { caller } = accessOf(ctx);
  return forbiddenError(
    `${caller.name}には、このねこの${RECORD_LABEL[type]}の${action}が許可されていません。${caller.howToAllow}`,
  );
}

function forbiddenError(message: string) {
  return new AppGraphqlError("FORBIDDEN", message);
}
