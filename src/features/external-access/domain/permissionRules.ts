import { z } from "zod";
import type { TimelineRecordType } from "@/features/timeline/domain/timelineEntry";

/**
 * 外部接続（AI との接続・API トークン）で読み取りを許可するかを選べる記録の種類。タイムラインの記録の種類
 * から、誕生日・お迎え日・メモリーへ移した日（猫のプロフィールから求める記念日）を
 * 除いたもの。記念日はプロフィールと同じく、猫を許可していれば読み取れる。
 *
 * クライアントのコンポーネントからも使うため、`TIMELINE_RECORD_TYPES`（DB に依存する
 * モジュール）は参照せずに並べる。過不足が無いことはテストで確かめる
 */
export const PERMISSION_RECORD_TYPES = [
  "feeding",
  "poop",
  "weight",
  "vomit",
  "water",
  "shampoo",
  "brushing",
  "cleaning",
  "symptom",
  "medicationDose",
  "hospitalVisit",
  "expense",
  "memo",
] as const satisfies readonly TimelineRecordType[];

export type PermissionRecordType = (typeof PERMISSION_RECORD_TYPES)[number];

/**
 * タイムラインのうち、記録の種類の権限にかかわらず読み取れる記念日の種類
 * （誕生日・お迎え日・メモリーへ移した日。どれも猫のプロフィールから求める）
 */
export const ALWAYS_ALLOWED_TIMELINE_TYPES = [
  "memorial",
  "birthday",
  "adoption",
] as const satisfies readonly TimelineRecordType[];

/**
 * 外部接続に家ごとに許可するかを選べる操作（ごはん商品・プリセット、家の名前・メンバー・
 * 招待、猫のプロフィール・通知の設定、ごはんの時間、メモのラベル）。読み取りの範囲と同じく、許可したものだけを
 * 行える。猫のプロフィール・通知の設定は、その家の猫のうち読み取りを許可している猫だけを扱える
 */
export const HOUSEHOLD_OPERATIONS = [
  "foodProduct:read",
  "foodProduct:create",
  "foodProduct:update",
  "feedingPreset:read",
  "feedingPreset:create",
  "feedingPreset:update",
  "feedingPreset:delete",
  "household:update",
  "householdMember:read",
  "householdMember:update",
  "householdInvitation:read",
  "householdInvitation:create",
  "householdInvitation:delete",
  "cat:create",
  "cat:update",
  "catNotification:read",
  "catNotification:update",
  "feedingSchedule:read",
  "feedingSchedule:create",
  "feedingSchedule:update",
  "feedingSchedule:delete",
  "memoLabel:read",
  "memoLabel:create",
  "memoLabel:update",
  "memoLabel:delete",
] as const;

export type HouseholdOperation = (typeof HOUSEHOLD_OPERATIONS)[number];

/** 設定画面・同意画面に表示する、家ごとの操作のまとまり */
export const HOUSEHOLD_OPERATION_GROUPS: {
  label: string;
  operations: { operation: HouseholdOperation; label: string }[];
}[] = [
  {
    label: "ごはん商品",
    operations: [
      { operation: "foodProduct:read", label: "読む" },
      { operation: "foodProduct:create", label: "追加" },
      { operation: "foodProduct:update", label: "編集" },
    ],
  },
  {
    label: "ごはんのプリセット",
    operations: [
      { operation: "feedingPreset:read", label: "読む" },
      { operation: "feedingPreset:create", label: "追加" },
      { operation: "feedingPreset:update", label: "編集" },
      { operation: "feedingPreset:delete", label: "削除" },
    ],
  },
  {
    label: "ごはんの時間",
    operations: [
      { operation: "feedingSchedule:read", label: "読む" },
      { operation: "feedingSchedule:create", label: "追加" },
      { operation: "feedingSchedule:update", label: "編集" },
      { operation: "feedingSchedule:delete", label: "削除" },
    ],
  },
  {
    label: "メモのラベル",
    operations: [
      { operation: "memoLabel:read", label: "読む" },
      { operation: "memoLabel:create", label: "追加" },
      { operation: "memoLabel:update", label: "編集" },
      { operation: "memoLabel:delete", label: "削除" },
    ],
  },
  {
    label: "ねこのプロフィール",
    operations: [
      { operation: "cat:create", label: "追加" },
      { operation: "cat:update", label: "編集" },
    ],
  },
  {
    label: "ねこの通知の設定",
    operations: [
      { operation: "catNotification:read", label: "読む" },
      { operation: "catNotification:update", label: "編集" },
    ],
  },
  {
    label: "家の名前",
    operations: [{ operation: "household:update", label: "編集" }],
  },
  {
    label: "家のメンバー",
    operations: [
      { operation: "householdMember:read", label: "読む" },
      { operation: "householdMember:update", label: "編集" },
    ],
  },
  {
    label: "家への招待",
    operations: [
      { operation: "householdInvitation:read", label: "読む" },
      { operation: "householdInvitation:create", label: "発行" },
      { operation: "householdInvitation:delete", label: "無効化" },
    ],
  },
];

/**
 * 外部接続に許可するかを選べる、共通のごはん商品（`catalog_food_products`）の操作。共通のごはん商品は
 * すべての家のユーザーが検索・追加に使うため、アプリ全体の権限が admin のユーザーだけが許可できる。
 * 家ごとの操作と同じく、許可したものだけを行える。以前のリクエストの操作（`catalogFoodProductRequest:*`）を
 * 許可したまま保存された接続もあるが、読むときにここにない操作は除く
 */
export const CATALOG_OPERATIONS = [
  "catalogFoodProduct:read",
  "catalogFoodProduct:create",
  "catalogFoodProduct:update",
] as const;

export type CatalogOperation = (typeof CATALOG_OPERATIONS)[number];

/** 設定画面・同意画面に表示する、共通のごはん商品の操作 */
export const CATALOG_OPERATION_GROUPS: {
  label: string;
  /** 共通のごはん商品の枠の中で、行の見出しに使う短い名前 */
  shortLabel: string;
  operations: { operation: CatalogOperation; label: string }[];
}[] = [
  {
    label: "共通のごはん商品",
    shortLabel: "商品",
    operations: [
      { operation: "catalogFoodProduct:read", label: "読む" },
      { operation: "catalogFoodProduct:create", label: "追加" },
      { operation: "catalogFoodProduct:update", label: "編集" },
    ],
  },
];

/**
 * 外部接続から読み取れる範囲と、書き込める範囲（`src/db/schema/access-permission-columns.ts` 参照）。
 * 読み取り・書き込み・操作のどれも、許可したものだけを持つ（許可リスト）。ここに無いものは行えないため、
 * 後から作った家・登録した猫も、許可し直すまで読み取れない
 *
 * - 読み取りは、家・猫・（猫ごとの）記録の種類を許可する。猫は家を、記録の種類は猫を読み取れるときだけ読み取れる
 * - 記録の書き込み（追加・編集）は、読み取りも許可している記録の種類だけを行える
 * - 家ごとの操作（ごはん商品・プリセット・家・猫など）は、読み取りを許可している家だけで行える
 * - 共通のごはん商品の操作は、admin のユーザーだけが行える
 */
export interface AccessPermissions {
  /** 読み取りを許可した家の ID */
  readableHouseholdIds: string[];
  /** 読み取りを許可した猫の ID。プロフィールと記念日を読み取れる */
  readableCatIds: string[];
  /** 猫の ID ごとに、読み取りを許可した記録の種類 */
  readableRecordTypes: Record<string, PermissionRecordType[]>;
  /** 猫の ID ごとに、書き込み（追加・編集）を許可した記録の種類 */
  writableRecordTypes: Record<string, PermissionRecordType[]>;
  /** 家の ID ごとに、許可した操作（`HOUSEHOLD_OPERATIONS`） */
  householdOperations: Record<string, HouseholdOperation[]>;
  /** 許可した共通のごはん商品の操作。admin のユーザーだけが行える */
  catalogOperations: CatalogOperation[];
}

/**
 * 何も許可していない（何も読み取れず、書き込みや操作もどれも行えない）状態。範囲を保存していない
 * 接続と、新しく発行するトークンはこれになる
 */
export const DEFAULT_PERMISSIONS: AccessPermissions = {
  readableHouseholdIds: [],
  readableCatIds: [],
  readableRecordTypes: {},
  writableRecordTypes: {},
  householdOperations: {},
  catalogOperations: [],
};

/** 読み取り・書き込み・操作のどれか 1 つでも許可しているか */
export function hasAnyPermission(permissions: AccessPermissions) {
  return (
    permissions.readableHouseholdIds.length > 0 ||
    permissions.catalogOperations.length > 0
  );
}

export function isHouseholdOperation(
  value: unknown,
): value is HouseholdOperation {
  return (HOUSEHOLD_OPERATIONS as readonly unknown[]).includes(value);
}

export function isCatalogOperation(value: unknown): value is CatalogOperation {
  return (CATALOG_OPERATIONS as readonly unknown[]).includes(value);
}

/**
 * 共通のごはん商品の操作を行えるか。接続に許可していて、今のユーザーが admin のときに限る。
 * 許可した後に admin でなくなったユーザーの接続では行えない
 */
export function isCatalogOperationAllowed(
  permissions: Pick<AccessPermissions, "catalogOperations">,
  role: "admin" | "member",
  operation: CatalogOperation,
) {
  return role === "admin" && permissions.catalogOperations.includes(operation);
}

/** 家を読み取れるか。読み取りを許可した家だけを読み取れる */
export function isHouseholdAllowed(
  permissions: Pick<AccessPermissions, "readableHouseholdIds">,
  householdId: string,
) {
  return permissions.readableHouseholdIds.includes(householdId);
}

/** 家ごとの操作を行えるか。読み取りを許可している家に限る */
export function isHouseholdOperationAllowed(
  permissions: AccessPermissions,
  householdId: string,
  operation: HouseholdOperation,
) {
  return (
    isHouseholdAllowed(permissions, householdId) &&
    (permissions.householdOperations[householdId] ?? []).includes(operation)
  );
}

export function isPermissionRecordType(
  value: unknown,
): value is PermissionRecordType {
  return (PERMISSION_RECORD_TYPES as readonly unknown[]).includes(value);
}

/**
 * 猫のプロフィールと記録を読み取れるか。猫の読み取りを許可していて、猫が今いる家の読み取りも
 * 許可しているときに限る。家の無い猫は読み取れない
 */
export function isCatAllowed(
  permissions: Pick<
    AccessPermissions,
    "readableHouseholdIds" | "readableCatIds"
  >,
  cat: { id: string; householdId: string | null },
) {
  if (cat.householdId === null) {
    return false;
  }
  return (
    isHouseholdAllowed(permissions, cat.householdId) &&
    permissions.readableCatIds.includes(cat.id)
  );
}

/** 猫について読み取れる記録の種類（猫そのものを読み取れるかは `isCatAllowed` で判定する） */
export function allowedRecordTypes(
  permissions: Pick<AccessPermissions, "readableRecordTypes">,
  catId: string,
): PermissionRecordType[] {
  const readable = permissions.readableRecordTypes[catId] ?? [];
  return PERMISSION_RECORD_TYPES.filter((type) => readable.includes(type));
}

/**
 * 猫について書き込める（追加・編集できる）記録の種類。書き込みを許可していて、読み取りも
 * 許可している種類に限る（猫そのものを読み取れるかは `isCatAllowed` で判定する）
 */
export function allowedWriteRecordTypes(
  permissions: Pick<
    AccessPermissions,
    "readableRecordTypes" | "writableRecordTypes"
  >,
  catId: string,
): PermissionRecordType[] {
  const writable = permissions.writableRecordTypes[catId] ?? [];
  return allowedRecordTypes(permissions, catId).filter((type) =>
    writable.includes(type),
  );
}

/** 設定画面・同意画面に表示する、許可する範囲のチェックの状態 */
export interface PermissionTree {
  households: PermissionTreeHousehold[];
  /**
   * 許可している共通のごはん商品の操作。admin でないユーザーは選べないため null
   * （画面にも表示しない）
   */
  catalogOperations: CatalogOperation[] | null;
}

/** 設定画面・同意画面に表示する、家ごとの猫と記録の種類のチェックの状態 */
export interface PermissionTreeHousehold {
  id: string;
  name: string;
  checked: boolean;
  /** 許可している家ごとの操作 */
  operations: HouseholdOperation[];
  cats: PermissionTreeCat[];
}

export interface PermissionTreeCat {
  id: string;
  name: string;
  /** メモリーへ移した猫なら true。書き込みは選べない */
  memorial: boolean;
  checked: boolean;
  /** 読み取りのチェックが付いている記録の種類 */
  checkedRecordTypes: PermissionRecordType[];
  /** 書き込みのチェックが付いている記録の種類 */
  writableRecordTypes: PermissionRecordType[];
}

/**
 * 保存した範囲から、画面に表示するチェックの状態を作る。親のチェックが外れているときは、
 * 子のチェックもすべて外れた状態にする
 */
export function buildPermissionTree(
  permissions: AccessPermissions,
  households: { id: string; name: string }[],
  cats: {
    id: string;
    name: string;
    householdId: string | null;
    memorialDate: string | null;
  }[],
): PermissionTreeHousehold[] {
  return households.map((household) => {
    const householdChecked = isHouseholdAllowed(permissions, household.id);
    return {
      id: household.id,
      name: household.name,
      checked: householdChecked,
      operations: householdChecked
        ? (permissions.householdOperations[household.id] ?? [])
        : [],
      cats: cats
        .filter((cat) => cat.householdId === household.id)
        .map((cat) => {
          const catChecked =
            householdChecked && permissions.readableCatIds.includes(cat.id);
          const memorial = cat.memorialDate != null;
          return {
            id: cat.id,
            name: cat.name,
            memorial,
            checked: catChecked,
            checkedRecordTypes: catChecked
              ? allowedRecordTypes(permissions, cat.id)
              : [],
            writableRecordTypes:
              catChecked && !memorial
                ? allowedWriteRecordTypes(permissions, cat.id)
                : [],
          };
        }),
    };
  });
}

/** フォームで送る、範囲の値を入れる hidden の input の name */
export const PERMISSIONS_FIELD_NAME = "mcpPermissions";

/** 1 回に保存できる家・猫の数の上限。所属する家・猫に絞り込む前の、不正に大きな値を弾く */
const MAX_IDS = 1000;

const idSchema = z.string().min(1).max(200);

const recordTypesById = z
  .record(
    idSchema,
    z
      .array(z.enum(PERMISSION_RECORD_TYPES))
      .max(PERMISSION_RECORD_TYPES.length),
  )
  .refine((value) => Object.keys(value).length <= MAX_IDS);

/**
 * フォームで送る値（`AccessPermissions` の JSON）の形。読み取りの範囲は必ず送る。外したものを送っていた
 * 以前の形（#702 より前に開いた画面からの送信）は、何も許可しない範囲で上書きしないよう断る。
 * 書き込み・操作は、省略したときは何も許可しない
 */
const mcpPermissionsInputSchema = z.object({
  readableHouseholdIds: z.array(idSchema).max(MAX_IDS),
  readableCatIds: z.array(idSchema).max(MAX_IDS),
  readableRecordTypes: recordTypesById,
  writableRecordTypes: recordTypesById.default({}),
  householdOperations: z
    .record(
      idSchema,
      z.array(z.enum(HOUSEHOLD_OPERATIONS)).max(HOUSEHOLD_OPERATIONS.length),
    )
    .refine((value) => Object.keys(value).length <= MAX_IDS)
    .default({}),
  catalogOperations: z
    .array(z.enum(CATALOG_OPERATIONS))
    .max(CATALOG_OPERATIONS.length)
    .default([]),
});

/** 範囲を選べる家・猫 */
type AccessiblePermissionSubjects = {
  householdIds: string[];
  cats: {
    id: string;
    householdId: string | null;
    memorialDate: string | null;
  }[];
  canUseCatalog: boolean;
};

/** フォームで送られた範囲（JSON）を、`parsePermissionsValue` で読む。JSON でなければ null */
export function parsePermissionsInput(
  value: FormDataEntryValue | null,
  accessible: AccessiblePermissionSubjects,
): AccessPermissions | null {
  if (typeof value !== "string") {
    return null;
  }
  let json: unknown;
  try {
    json = JSON.parse(value);
  } catch {
    return null;
  }
  return parsePermissionsValue(json, accessible);
}

/**
 * 送られた範囲を検証し、ユーザーが所属する家・参照できる猫だけに絞り込む。
 * 形が正しくなければ null。
 *
 * 猫は、読み取りを許可した家の猫だけを保存する。記録の種類・書き込みの範囲は、読み取りを許可した
 * 猫の分だけを、家の操作は、読み取りを許可した家の分だけを保存する。書き込みの範囲は、読み取りも
 * 許可している種類だけで、メモリーへ移した猫の分は保存しない。
 * 共通のごはん商品の操作は、admin のユーザー（`accessible.canUseCatalog`）のときだけ保存する。
 * どれも決まった並び順（所属する家・参照できる猫の順、記録の種類・操作の定義の順）で保存する
 */
export function parsePermissionsValue(
  value: unknown,
  accessible: AccessiblePermissionSubjects,
): AccessPermissions | null {
  const parsed = mcpPermissionsInputSchema.safeParse(value);
  if (!parsed.success) {
    return null;
  }
  const input = parsed.data;

  const readableHouseholdIds = unique(accessible.householdIds).filter((id) =>
    input.readableHouseholdIds.includes(id),
  );
  const readableCats = accessible.cats.filter(
    (cat) =>
      cat.householdId !== null &&
      readableHouseholdIds.includes(cat.householdId) &&
      input.readableCatIds.includes(cat.id),
  );
  const readableRecordTypes: AccessPermissions["readableRecordTypes"] = {};
  const writableRecordTypes: AccessPermissions["writableRecordTypes"] = {};
  for (const cat of readableCats) {
    const readable = PERMISSION_RECORD_TYPES.filter((type) =>
      (input.readableRecordTypes[cat.id] ?? []).includes(type),
    );
    if (readable.length > 0) {
      readableRecordTypes[cat.id] = readable;
    }
    // メモリーへ移した猫には書き込めないため、書き込みの範囲は保存しない
    const writable =
      cat.memorialDate != null
        ? []
        : readable.filter((type) =>
            (input.writableRecordTypes[cat.id] ?? []).includes(type),
          );
    if (writable.length > 0) {
      writableRecordTypes[cat.id] = writable;
    }
  }
  const householdOperations: AccessPermissions["householdOperations"] = {};
  for (const householdId of readableHouseholdIds) {
    const operations = HOUSEHOLD_OPERATIONS.filter((operation) =>
      (input.householdOperations[householdId] ?? []).includes(operation),
    );
    if (operations.length > 0) {
      householdOperations[householdId] = operations;
    }
  }
  const catalogOperations = accessible.canUseCatalog
    ? CATALOG_OPERATIONS.filter((operation) =>
        input.catalogOperations.includes(operation),
      )
    : [];
  return {
    readableHouseholdIds,
    readableCatIds: unique(readableCats.map((cat) => cat.id)),
    readableRecordTypes,
    writableRecordTypes,
    householdOperations,
    catalogOperations,
  };
}

function unique(values: string[]) {
  return [...new Set(values)];
}
