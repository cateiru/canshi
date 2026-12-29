import {
  type AccessPermissions,
  buildPermissionTree,
  CATALOG_OPERATION_GROUPS,
  CATALOG_OPERATIONS,
  type CatalogOperation,
  HOUSEHOLD_OPERATION_GROUPS,
  HOUSEHOLD_OPERATIONS,
  type HouseholdOperation,
  PERMISSION_RECORD_TYPES,
  type PermissionRecordType,
  type PermissionTreeCat,
  type PermissionTreeHousehold,
} from "@/domain/external-access/permissionRules";
import {
  type GraphqlBuilder,
  graphqlDefinition,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { graphqlNameEnumValues } from "@/features/graphql/presentation/enumValues";
import { invalidInputError } from "@/features/graphql/presentation/errors";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import { viewerRef } from "@/features/users/presentation/graphql";
import {
  getPermissionSubjects,
  type PermissionSubjects,
  parsePermissions,
} from "@/infrastructure/external-access/permissions";
import { INVALID_PERMISSIONS_ERROR } from "./messages";

/*
 * 外部接続（AI との接続・API トークン）に許可した範囲。許可したものだけを、家 → 猫 → 記録の種類の階層で返し、
 * 同じ形で受け取る。画面と同じく、今所属している家・参照できる猫の分だけを扱う
 */

/** 許可した範囲。`AiConnection`・`ApiToken` の項目として返す */
export const accessPermissionsRef =
  graphqlObjectRef<AccessPermissions>("AccessPermissions");
const householdPermissionsRef = graphqlObjectRef<PermissionTreeHousehold>(
  "HouseholdAccessPermissions",
);
const catPermissionsRef = graphqlObjectRef<PermissionTreeCat>(
  "CatAccessPermissions",
);

/** 範囲を選べる家・猫。いくつかの接続・トークンの範囲を並べて読んでも、1 回だけ読む */
const subjectsLoader = graphqlLoader<PermissionSubjects>(
  async (_userIds, _args, { user, env }) =>
    new Map([[user.id, await getPermissionSubjects(user.id, env.DB)]]),
);

/** 操作 → 画面での呼び方（「ごはん商品：読む」） */
function operationLabels<Operation extends string>(
  groups: readonly {
    label: string;
    operations: readonly { operation: Operation; label: string }[];
  }[],
) {
  const labels = new Map(
    groups.flatMap((group) =>
      group.operations.map(({ operation, label }) => [
        operation,
        `${group.label}：${label}`,
      ]),
    ),
  );
  return (operation: Operation) => labels.get(operation);
}

const accessRecordTypeEnum = graphqlDefinition((builder) =>
  builder.enumType("AccessRecordType", {
    description: "外部接続に、読み取り・書き込みを許可できる記録の種類",
    values: graphqlNameEnumValues(PERMISSION_RECORD_TYPES),
  }),
);
const householdOperationEnum = graphqlDefinition((builder) =>
  builder.enumType("HouseholdAccessOperation", {
    description: "外部接続に、家ごとに許可できる操作",
    values: graphqlNameEnumValues(
      HOUSEHOLD_OPERATIONS,
      operationLabels(HOUSEHOLD_OPERATION_GROUPS),
    ),
  }),
);
const catalogOperationEnum = graphqlDefinition((builder) =>
  builder.enumType("CatalogAccessOperation", {
    description: "外部接続に許可できる、共通のごはん商品の操作",
    values: graphqlNameEnumValues(
      CATALOG_OPERATIONS,
      operationLabels(CATALOG_OPERATION_GROUPS),
    ),
  }),
);

type PermissionsInput = {
  households: {
    householdId: string;
    operations?: HouseholdOperation[] | null;
    cats?:
      | {
          catId: string;
          readableRecordTypes?: PermissionRecordType[] | null;
          writableRecordTypes?: PermissionRecordType[] | null;
        }[]
      | null;
  }[];
  catalogOperations?: CatalogOperation[] | null;
};

/** 範囲の入力。指定しなかったものは許可しない */
export const accessPermissionsInput = graphqlDefinition((builder) => {
  const CatInput = builder.inputType("CatAccessPermissionsInput", {
    description:
      "読み取りを許可するねこ。プロフィールと記念日を読み取れるようになる",
    fields: (t) => ({
      catId: t.id({ required: true }),
      readableRecordTypes: t.field({ type: [accessRecordTypeEnum(builder)] }),
      writableRecordTypes: t.field({
        type: [accessRecordTypeEnum(builder)],
        description:
          "追加・編集を許可する記録。readableRecordTypes にもあるものだけを許可する。メモリーへ移したねこには許可できない",
      }),
    }),
  });
  const HouseholdInput = builder.inputType("HouseholdAccessPermissionsInput", {
    description: "読み取りを許可する家",
    fields: (t) => ({
      householdId: t.id({ required: true }),
      operations: t.field({ type: [householdOperationEnum(builder)] }),
      cats: t.field({ type: [CatInput], description: "この家のねこ" }),
    }),
  });
  return builder.inputType("AccessPermissionsInput", {
    description:
      "外部接続に許可する範囲。前の範囲はすべて置き換わり、指定しなかったものは許可しない。所属していない家・参照できないねこは無視する",
    fields: (t) => ({
      households: t.field({ type: [HouseholdInput], required: true }),
      catalogOperations: t.field({
        type: [catalogOperationEnum(builder)],
        description:
          "Viewer.canAllowCatalogOperations が true のときだけ許可できる",
      }),
    }),
  });
});

/** 範囲の入力を、画面のフォームと同じ規則で確かめ、許可できるものだけに絞り込む */
export async function parsePermissionsArg(
  { user, env }: GraphqlContext,
  { households, catalogOperations }: PermissionsInput,
): Promise<AccessPermissions> {
  const cats = households.flatMap((household) => household.cats ?? []);
  const permissions = await parsePermissions(
    user.id,
    {
      readableHouseholdIds: households.map(({ householdId }) => householdId),
      readableCatIds: cats.map(({ catId }) => catId),
      readableRecordTypes: Object.fromEntries(
        cats.map((cat) => [cat.catId, cat.readableRecordTypes ?? []]),
      ),
      writableRecordTypes: Object.fromEntries(
        cats.map((cat) => [cat.catId, cat.writableRecordTypes ?? []]),
      ),
      householdOperations: Object.fromEntries(
        households.map(({ householdId, operations }) => [
          householdId,
          operations ?? [],
        ]),
      ),
      catalogOperations: catalogOperations ?? [],
    } satisfies AccessPermissions,
    env.DB,
  );
  if (!permissions) {
    throw invalidInputError({ permissions: [INVALID_PERMISSIONS_ERROR] });
  }
  return permissions;
}

/** 許可した家・猫の数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_SUBJECTS = 3;

export function defineExternalAccessGraphql(builder: GraphqlBuilder) {
  builder.objectType(catPermissionsRef(builder), {
    description:
      "読み取りを許可したねこ。プロフィールと記念日は、記録の種類によらず読み取れる",
    fields: (t) => ({
      catId: t.exposeID("id"),
      readableRecordTypes: t.expose("checkedRecordTypes", {
        type: [accessRecordTypeEnum(builder)],
      }),
      writableRecordTypes: t.expose("writableRecordTypes", {
        type: [accessRecordTypeEnum(builder)],
        description: "追加・編集を許可した記録",
      }),
    }),
  });
  builder.objectType(householdPermissionsRef(builder), {
    description: "読み取りを許可した家",
    fields: (t) => ({
      householdId: t.exposeID("id"),
      operations: t.expose("operations", {
        type: [householdOperationEnum(builder)],
      }),
      cats: t.field({
        type: [catPermissionsRef(builder)],
        description: "この家のねこのうち、読み取りを許可したもの",
        complexity: { field: 1, multiplier: TYPICAL_SUBJECTS },
        resolve: ({ cats }) => cats.filter(({ checked }) => checked),
      }),
    }),
  });
  builder.objectType(accessPermissionsRef(builder), {
    description:
      "外部接続に許可した範囲。ここにないものは、読み取りも書き込みもできない。後から作った家・登録したねこも、許可し直すまで読み取れない",
    fields: (t) => ({
      households: t.field({
        type: [householdPermissionsRef(builder)],
        complexity: { field: 1, multiplier: TYPICAL_SUBJECTS },
        resolve: async (permissions, _args, ctx) => {
          const subjects = await subjectsLoader(ctx, null).load(ctx.user.id);
          return subjects
            ? buildPermissionTree(
                permissions,
                subjects.households,
                subjects.cats,
              ).filter(({ checked }) => checked)
            : [];
        },
      }),
      catalogOperations: t.field({
        type: [catalogOperationEnum(builder)],
        resolve: ({ catalogOperations }, _args, { user }) =>
          user.role === "admin" ? catalogOperations : [],
      }),
    }),
  });

  builder.objectField(viewerRef(builder), "canAllowCatalogOperations", (t) =>
    t.boolean({
      description:
        "外部接続に、共通のごはん商品の操作を許可できるか。false なら選択肢を出さない",
      resolve: ({ role }) => role === "admin",
    }),
  );
}
