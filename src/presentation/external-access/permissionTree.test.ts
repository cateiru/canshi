import { describe, expect, it } from "vitest";
import {
  type AccessPermissions,
  CATALOG_OPERATIONS,
  HOUSEHOLD_OPERATIONS,
  PERMISSION_RECORD_TYPES,
  PERMISSIONS_FIELD_NAME,
} from "@/domain/external-access/permissionRules";
import type {
  AccessPermissionFieldsFragment,
  PermissionSubjectFieldsFragment,
} from "./accessPermissions.generated";
import { readPermissionsInput, toPermissionTree } from "./permissionTree";

const subjects: PermissionSubjectFieldsFragment = {
  viewer: { id: "user-1", canAllowCatalogOperations: true },
  households: [
    {
      id: "house-1",
      name: "家1",
      // 新しく登録した順
      cats: [
        { id: "memorial", name: "とら", memorialDate: "2026-01-01" },
        { id: "cat-1", name: "たま", memorialDate: null },
      ],
    },
    { id: "house-2", name: "家2", cats: [] },
  ],
};

const allowed: AccessPermissionFieldsFragment = {
  households: [
    {
      householdId: "house-1",
      operations: ["CAT_UPDATE", "FOOD_PRODUCT_READ"],
      cats: [
        {
          catId: "cat-1",
          readableRecordTypes: ["HOSPITAL_VISIT", "FEEDING"],
          writableRecordTypes: ["FEEDING"],
        },
      ],
    },
  ],
  catalogOperations: ["CATALOG_FOOD_PRODUCT_READ"],
};

function formData(permissions: AccessPermissions) {
  const data = new FormData();
  data.set(PERMISSIONS_FIELD_NAME, JSON.stringify(permissions));
  return data;
}

describe("toPermissionTree", () => {
  it("許可した範囲をチェックの状態にし、ねこは登録した順に並べる", () => {
    expect(toPermissionTree(subjects, allowed)).toEqual({
      households: [
        {
          id: "house-1",
          name: "家1",
          checked: true,
          operations: ["foodProduct:read", "cat:update"],
          cats: [
            {
              id: "cat-1",
              name: "たま",
              memorial: false,
              checked: true,
              checkedRecordTypes: ["feeding", "hospitalVisit"],
              writableRecordTypes: ["feeding"],
            },
            {
              id: "memorial",
              name: "とら",
              memorial: true,
              checked: false,
              checkedRecordTypes: [],
              writableRecordTypes: [],
            },
          ],
        },
        {
          id: "house-2",
          name: "家2",
          checked: false,
          operations: [],
          cats: [],
        },
      ],
      catalogOperations: ["catalogFoodProduct:read"],
    });
  });

  it("共通のごはん商品の操作を許可できなければ、選択肢を出さない", () => {
    const tree = toPermissionTree({
      ...subjects,
      viewer: { id: "user-1", canAllowCatalogOperations: false },
    });
    expect(tree.catalogOperations).toBeNull();
    expect(tree.households.every(({ checked }) => !checked)).toBe(true);
  });
});

describe("readPermissionsInput", () => {
  it("選んだ範囲を GraphQL で送る形にし、読み直すと元のチェックの状態に戻る", () => {
    const tree = toPermissionTree(subjects);
    const input = readPermissionsInput(
      formData({
        readableHouseholdIds: ["house-1"],
        readableCatIds: ["cat-1"],
        readableRecordTypes: { "cat-1": [...PERMISSION_RECORD_TYPES] },
        writableRecordTypes: { "cat-1": ["medicationDose"] },
        householdOperations: { "house-1": [...HOUSEHOLD_OPERATIONS] },
        catalogOperations: [...CATALOG_OPERATIONS],
      }),
      tree,
    );
    expect(input.households).toHaveLength(1);
    expect(input.households[0].operations).toContain("CAT_NOTIFICATION_UPDATE");
    expect(input.households[0].cats[0].writableRecordTypes).toEqual([
      "MEDICATION_DOSE",
    ]);

    const [household] = toPermissionTree(subjects, input).households;
    expect(household.operations).toEqual([...HOUSEHOLD_OPERATIONS]);
    expect(household.cats[0].checkedRecordTypes).toEqual([
      ...PERMISSION_RECORD_TYPES,
    ]);
    expect(household.cats[0].writableRecordTypes).toEqual(["medicationDose"]);
  });
});
