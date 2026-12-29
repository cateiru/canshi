import {
  type AccessPermissions,
  buildPermissionTree,
  CATALOG_OPERATIONS,
  DEFAULT_PERMISSIONS,
  HOUSEHOLD_OPERATIONS,
  PERMISSION_RECORD_TYPES,
  PERMISSIONS_FIELD_NAME,
  type PermissionTree,
} from "@/domain/external-access/permissionRules";
import { toGraphqlNameEnum } from "@/features/graphql/presentation/enumValues";
import type {
  AccessPermissionFieldsFragment,
  PermissionSubjectFieldsFragment,
} from "./accessPermissions.generated";

/**
 * GraphQL で読んだ、範囲を選べる家・猫と許可した範囲から、`PermissionTreeField` のチェックの状態を作る。
 * 許可した範囲を渡さなければ、何も許可していない状態にする
 */
export function toPermissionTree(
  { viewer, households }: PermissionSubjectFieldsFragment,
  allowed?: AccessPermissionFieldsFragment,
): PermissionTree {
  const permissions = allowed
    ? toAccessPermissions(allowed)
    : DEFAULT_PERMISSIONS;
  return {
    households: buildPermissionTree(
      permissions,
      households,
      // GraphQL では新しく登録した順に返る。範囲を選ぶ欄では、登録した順に並べる
      households.flatMap(({ id: householdId, cats }) =>
        cats.map((cat) => ({ ...cat, householdId })).reverse(),
      ),
    ),
    catalogOperations: viewer.canAllowCatalogOperations
      ? permissions.catalogOperations
      : null,
  };
}

function toAccessPermissions({
  households,
  catalogOperations,
}: AccessPermissionFieldsFragment): AccessPermissions {
  const cats = households.flatMap((household) => household.cats);
  return {
    readableHouseholdIds: households.map(({ householdId }) => householdId),
    readableCatIds: cats.map(({ catId }) => catId),
    readableRecordTypes: Object.fromEntries(
      cats.map((cat) => [
        cat.catId,
        fromEnums(PERMISSION_RECORD_TYPES, cat.readableRecordTypes),
      ]),
    ),
    writableRecordTypes: Object.fromEntries(
      cats.map((cat) => [
        cat.catId,
        fromEnums(PERMISSION_RECORD_TYPES, cat.writableRecordTypes),
      ]),
    ),
    householdOperations: Object.fromEntries(
      households.map(({ householdId, operations }) => [
        householdId,
        fromEnums(HOUSEHOLD_OPERATIONS, operations),
      ]),
    ),
    catalogOperations: fromEnums(CATALOG_OPERATIONS, catalogOperations),
  };
}

/** 名前の一覧のうち、GraphQL の enum の値が `values` にあるもの。並び順は一覧の順にする */
function fromEnums<Name extends string>(
  names: readonly Name[],
  values: readonly string[],
): Name[] {
  return names.filter((name) => values.includes(toGraphqlNameEnum(name)));
}

/** GraphQL の `AccessPermissionsInput` */
export type AccessPermissionsInput = ReturnType<typeof readPermissionsInput>;

/**
 * フォームの `PermissionTreeField` で選んだ範囲を、GraphQL で送る形にする。`tree` には、欄に渡したものを渡す。
 * 欄が選択肢のない案内だけのときは範囲を送らないため、呼ぶ前に送信できないようにしておく
 */
export function readPermissionsInput(formData: FormData, tree: PermissionTree) {
  const permissions: AccessPermissions = JSON.parse(
    String(formData.get(PERMISSIONS_FIELD_NAME)),
  );
  return {
    households: tree.households
      .filter(({ id }) => permissions.readableHouseholdIds.includes(id))
      .map(({ id, cats }) => ({
        householdId: id,
        operations: (permissions.householdOperations[id] ?? []).map(
          toGraphqlNameEnum,
        ),
        cats: cats
          .filter((cat) => permissions.readableCatIds.includes(cat.id))
          .map((cat) => ({
            catId: cat.id,
            readableRecordTypes: (
              permissions.readableRecordTypes[cat.id] ?? []
            ).map(toGraphqlNameEnum),
            writableRecordTypes: (
              permissions.writableRecordTypes[cat.id] ?? []
            ).map(toGraphqlNameEnum),
          })),
      })),
    catalogOperations: permissions.catalogOperations.map(toGraphqlNameEnum),
  };
}
