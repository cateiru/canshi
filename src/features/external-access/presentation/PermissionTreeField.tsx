"use client";

import { FoodProductIcon, HouseholdIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { useState } from "react";
import { Button, Disclosure, DisclosurePanel } from "react-aria-components";
import { TbTriangleFilled } from "react-icons/tb";
import { Alert, Checkbox } from "@/components/ui";
import { CatIcon } from "@/features/cats/presentation/CatIcon";
import { MemorialBadge } from "@/features/cats/presentation/MemorialBadge";
import {
  TIMELINE_TYPE_ICON,
  TIMELINE_TYPE_LABEL,
} from "@/features/timeline/domain/labels";
import {
  type AccessPermissions,
  CATALOG_OPERATION_GROUPS,
  CATALOG_OPERATIONS,
  type CatalogOperation,
  HOUSEHOLD_OPERATION_GROUPS,
  HOUSEHOLD_OPERATIONS,
  type HouseholdOperation,
  hasAnyPermission,
  PERMISSION_RECORD_TYPES,
  PERMISSIONS_FIELD_NAME,
  type PermissionRecordType,
  type PermissionTreeHousehold,
} from "../domain/permissionRules";
import styles from "./PermissionTreeField.module.css";

type PermissionTreeFieldProps = {
  /** 表示する家・猫と、最初のチェックの状態 */
  tree: PermissionTreeHousehold[];
  /**
   * 共通のごはん商品の操作の、最初のチェックの状態。admin でないユーザーは選べないため
   * null（省略）にし、項目も表示しない
   */
  catalogOperations?: CatalogOperation[] | null;
  /** 「このアプリ」のような、範囲を許可する相手の呼び方 */
  subject: string;
};

/**
 * チェックの状態。家・猫・（猫ごとの）記録の種類の読み取り・書き込みと、（家ごとの）ごはん商品・
 * プリセットの操作、共通のごはん商品の操作のうち、チェックが付いているもの
 */
type CheckedState = {
  households: Set<string>;
  cats: Set<string>;
  records: Map<string, Set<PermissionRecordType>>;
  writes: Map<string, Set<PermissionRecordType>>;
  operations: Map<string, Set<HouseholdOperation>>;
  catalog: Set<CatalogOperation>;
};

/**
 * 外部接続（AI との接続・API トークン）から読み取れる範囲と書き込める範囲を、家 → 猫 → 記録の種類の階層の
 * チェックボックスで選ぶフォームの項目。記録の種類ごとに「読む」「書く」（追加・編集）を、
 * 家ごとにごはん商品・プリセット・家・猫などの操作を選ぶ。admin のユーザーには、家とは別に
 * 共通のごはん商品の操作も表示する。送信ボタンは持たず、選んだ範囲を hidden の
 * input（`PERMISSIONS_FIELD_NAME`）に JSON で入れる。設定画面・トークンの発行（Server Action）と同意画面
 * （Worker への POST）で共通に使う。
 *
 * チェックボックスの数が多いため、家と猫の行には記録の「読む」「書く」をまとめて選ぶチェックボックス
 * だけを出す。家ごとの操作と猫の一覧は家の「詳細な設定」に、記録の種類ごとの選択は猫の名前を
 * 押すと開く中にしまい、どちらも既定では閉じる。
 *
 * - 家・猫の「書く」を付けると、その家の猫（その猫）のすべての記録の種類の「読む」「書く」に付く。
 *   外すと書き込みだけが外れ、読み取りは残る。家の「書く」は記録だけで、家ごとの操作には付けない
 * - 親のチェックを外すと、子のチェック（書き込み・操作を含む）もすべて外れる
 * - 親にチェックを付けると、子の読み取りにすべてチェックが付く（書き込みには付けない）
 * - 子にチェックを付けると、親にもチェックが付く
 * - 書き込みは読み取りを含むため、「書く」を付けると「読む」にも付き、「読む」を外すと
 *   「書く」も外れる
 * - 親にチェックが付いていて、子の読み取りの一部だけにチェックが付いているときは「一部」の表示にする
 *
 * 読み取り・書き込み・操作のどれも、チェックを付けたものだけを許可したものとして送る（`toPermissions` 参照）。
 * 表示した後に作った家・登録した猫などは、許可し直すまで読み取れない。何もチェックを付けていないときは、
 * {subject}から何も読み取れないことを伝える
 */
export function PermissionTreeField({
  tree,
  catalogOperations = null,
  subject,
}: PermissionTreeFieldProps) {
  const [checked, setChecked] = useState(() =>
    initialState(tree, catalogOperations ?? []),
  );

  const update = (change: (draft: CheckedState) => void) => {
    setChecked((current) => {
      const draft: CheckedState = {
        households: new Set(current.households),
        cats: new Set(current.cats),
        records: copySets(current.records),
        writes: copySets(current.writes),
        operations: copySets(current.operations),
        catalog: new Set(current.catalog),
      };
      change(draft);
      return draft;
    });
  };

  const setCat = (draft: CheckedState, catId: string, value: boolean) => {
    toggle(draft.cats, catId, value);
    draft.records.set(catId, new Set(value ? PERMISSION_RECORD_TYPES : []));
    if (!value) {
      draft.writes.set(catId, new Set());
    }
  };

  const emptyMessage = (
    <p className={styles.empty}>
      所属している家がありません。家を作成するか、家に参加すると選べるようになります。
    </p>
  );
  if (tree.length === 0 && catalogOperations === null) {
    return emptyMessage;
  }

  const permissions = toPermissions(tree, checked);
  return (
    <div className={styles.field}>
      <input
        type="hidden"
        name={PERMISSIONS_FIELD_NAME}
        value={JSON.stringify(permissions)}
      />
      {hasAnyPermission(permissions) ? null : (
        <Alert color="warning" role="status" className={styles.nothingAllowed}>
          まだ何も許可していません。このままでは、{subject}
          から何も読み取れません。許可する家・ねこ・記録にチェックを入れてください。
        </Alert>
      )}
      {tree.length === 0 ? (
        emptyMessage
      ) : (
        <ul className={styles.households}>
          {tree.map((household) => {
            const householdChecked = checked.households.has(household.id);
            const allCatsFull = household.cats.every(
              (cat) =>
                checked.cats.has(cat.id) &&
                isAllRecordsChecked(checked, cat.id),
            );
            // メモリーへ移した猫には書き込めないため、家の「書く」はそれ以外の猫だけを対象にする
            const writableCats = household.cats.filter((cat) => !cat.memorial);
            const allCatsWritable =
              writableCats.length > 0 &&
              writableCats.every((cat) =>
                isAllRecordsWritable(checked, cat.id),
              );
            const someCatsWritable = writableCats.some(
              (cat) => (checked.writes.get(cat.id)?.size ?? 0) > 0,
            );
            const operations = checked.operations.get(household.id);
            return (
              <li key={household.id} className={styles.household}>
                <div className={styles.row}>
                  <span className={styles.householdName}>
                    <ScaledIcon
                      icon={HouseholdIcon}
                      className={styles.icon}
                      size={20}
                      aria-hidden="true"
                    />
                    <span className={styles.name}>{household.name}</span>
                  </span>
                  <span className={styles.choices}>
                    <Checkbox
                      aria-label={`${household.name}の記録を読む`}
                      isSelected={householdChecked && allCatsFull}
                      isIndeterminate={householdChecked && !allCatsFull}
                      onChange={(value) =>
                        update((draft) => {
                          toggle(draft.households, household.id, value);
                          for (const cat of household.cats) {
                            setCat(draft, cat.id, value);
                          }
                          if (!value) {
                            draft.operations.set(household.id, new Set());
                          }
                        })
                      }
                    >
                      読む
                    </Checkbox>
                    <Checkbox
                      aria-label={`${household.name}の記録を書く`}
                      isSelected={allCatsWritable}
                      isIndeterminate={!allCatsWritable && someCatsWritable}
                      isDisabled={writableCats.length === 0}
                      onChange={(value) =>
                        update((draft) => {
                          for (const cat of writableCats) {
                            setCatWrites(draft, cat.id, value);
                          }
                          if (value) {
                            draft.households.add(household.id);
                          }
                        })
                      }
                    >
                      書く
                    </Checkbox>
                  </span>
                </div>
                <Disclosure className={styles.details}>
                  <Button
                    slot="trigger"
                    className={styles.detailsTrigger}
                    aria-label={`${household.name}の詳細な設定`}
                  >
                    <ScaledIcon
                      icon={TbTriangleFilled}
                      aria-hidden="true"
                      size={10}
                      className={styles.caret}
                    />
                    詳細な設定
                  </Button>
                  <DisclosurePanel>
                    <div className={styles.detailsPanel}>
                      <section
                        aria-label={`${household.name}の操作`}
                        className={styles.section}
                      >
                        <span className={styles.sectionLabel}>
                          ごはん商品・家・ねこなどの操作
                        </span>
                        {HOUSEHOLD_OPERATION_GROUPS.map((group) => (
                          <fieldset
                            key={group.label}
                            aria-label={`${household.name}の${group.label}`}
                            className={styles.operationGroup}
                          >
                            <span className={styles.operationLabel}>
                              {group.label}
                            </span>
                            <span className={styles.operationChoices}>
                              {group.operations.map(({ operation, label }) => (
                                <Checkbox
                                  key={operation}
                                  aria-label={`${group.label}を${label}`}
                                  isSelected={
                                    operations?.has(operation) ?? false
                                  }
                                  onChange={(value) =>
                                    update((draft) => {
                                      const set =
                                        draft.operations.get(household.id) ??
                                        new Set();
                                      toggle(set, operation, value);
                                      draft.operations.set(household.id, set);
                                      if (value) {
                                        draft.households.add(household.id);
                                      }
                                    })
                                  }
                                >
                                  {label}
                                </Checkbox>
                              ))}
                            </span>
                          </fieldset>
                        ))}
                      </section>
                      <section
                        aria-label={`${household.name}のねこごとの記録`}
                        className={styles.section}
                      >
                        <span className={styles.sectionLabel}>
                          ねこごとの記録
                        </span>
                        {household.cats.length === 0 ? (
                          <p className={styles.noCats}>
                            この家にはねこがいません。
                          </p>
                        ) : (
                          <ul className={styles.cats}>
                            {household.cats.map((cat) => (
                              <CatPermissionItem
                                key={cat.id}
                                cat={cat}
                                checked={checked}
                                onCatChange={(value) =>
                                  update((draft) => {
                                    setCat(draft, cat.id, value);
                                    if (value) {
                                      draft.households.add(household.id);
                                    }
                                  })
                                }
                                onCatWritesChange={(value) =>
                                  update((draft) => {
                                    setCatWrites(draft, cat.id, value);
                                    if (value) {
                                      draft.households.add(household.id);
                                    }
                                  })
                                }
                                onReadChange={(type, value) =>
                                  update((draft) => {
                                    setRead(draft, cat.id, type, value);
                                    if (value) {
                                      draft.cats.add(cat.id);
                                      draft.households.add(household.id);
                                    }
                                  })
                                }
                                onWriteChange={(type, value) =>
                                  update((draft) => {
                                    const writes =
                                      draft.writes.get(cat.id) ?? new Set();
                                    toggle(writes, type, value);
                                    draft.writes.set(cat.id, writes);
                                    // 書き込みは読み取りを含む
                                    if (value) {
                                      setRead(draft, cat.id, type, true);
                                      draft.cats.add(cat.id);
                                      draft.households.add(household.id);
                                    }
                                  })
                                }
                              />
                            ))}
                          </ul>
                        )}
                      </section>
                    </div>
                  </DisclosurePanel>
                </Disclosure>
              </li>
            );
          })}
        </ul>
      )}
      {catalogOperations !== null ? (
        <fieldset aria-label="共通のごはん商品" className={styles.catalog}>
          <span className={styles.catalogLabel}>
            <ScaledIcon
              icon={FoodProductIcon}
              className={styles.icon}
              size={20}
              aria-hidden="true"
            />
            共通のごはん商品
          </span>
          <p className={styles.catalogNote}>
            管理者だけが選べます。すべての家で検索・追加に使う商品と、商品のリクエストを、
            {subject}から扱えるようにします。
          </p>
          {CATALOG_OPERATION_GROUPS.map((group) => (
            <fieldset
              key={group.label}
              aria-label={group.shortLabel}
              className={styles.operationGroup}
            >
              <span className={styles.operationLabel}>{group.shortLabel}</span>
              <span className={styles.operationChoices}>
                {group.operations.map(({ operation, label }) => (
                  <Checkbox
                    key={operation}
                    aria-label={`${group.label}を${label}`}
                    isSelected={checked.catalog.has(operation)}
                    onChange={(value) =>
                      update((draft) => {
                        toggle(draft.catalog, operation, value);
                      })
                    }
                  >
                    {label}
                  </Checkbox>
                ))}
              </span>
            </fieldset>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}

type CatPermissionItemProps = {
  cat: PermissionTreeHousehold["cats"][number];
  checked: CheckedState;
  onCatChange: (value: boolean) => void;
  onCatWritesChange: (value: boolean) => void;
  onReadChange: (type: PermissionRecordType, value: boolean) => void;
  onWriteChange: (type: PermissionRecordType, value: boolean) => void;
};

/**
 * 猫の行。猫の名前を押すと、記録の種類ごとの「読む」「書く」を開閉する（既定では閉じる）。
 * 猫の「読む」「書く」は開閉のボタンの外に置き、閉じたままでもまとめて選べるようにする。
 * メモリーへ移した猫は、「書く」を選べない
 */
function CatPermissionItem({
  cat,
  checked,
  onCatChange,
  onCatWritesChange,
  onReadChange,
  onWriteChange,
}: CatPermissionItemProps) {
  const catChecked = checked.cats.has(cat.id);
  const allRecords = isAllRecordsChecked(checked, cat.id);
  const allWritable = isAllRecordsWritable(checked, cat.id);
  const recordTypes = checked.records.get(cat.id);
  const writeTypes = checked.writes.get(cat.id);
  return (
    <li className={styles.cat}>
      <Disclosure>
        <div className={styles.row}>
          <Button slot="trigger" className={styles.catTrigger}>
            <ScaledIcon
              icon={TbTriangleFilled}
              aria-hidden="true"
              size={10}
              className={styles.caret}
            />
            <ScaledIcon
              icon={CatIcon}
              className={styles.icon}
              size={20}
              aria-hidden="true"
            />
            <span className={styles.name}>{cat.name}</span>
            {cat.memorial ? <MemorialBadge /> : null}
          </Button>
          <span className={styles.choices}>
            <Checkbox
              aria-label={`${cat.name}の記録を読む`}
              isSelected={catChecked && allRecords}
              isIndeterminate={catChecked && !allRecords}
              onChange={onCatChange}
            >
              読む
            </Checkbox>
            <Checkbox
              aria-label={`${cat.name}の記録を書く`}
              isSelected={allWritable}
              isIndeterminate={!allWritable && (writeTypes?.size ?? 0) > 0}
              isDisabled={cat.memorial}
              onChange={onCatWritesChange}
            >
              書く
            </Checkbox>
          </span>
        </div>
        <DisclosurePanel>
          <fieldset aria-label={`${cat.name}の記録`} className={styles.records}>
            {PERMISSION_RECORD_TYPES.map((type) => {
              const Icon = TIMELINE_TYPE_ICON[type];
              const label = TIMELINE_TYPE_LABEL[type];
              return (
                <fieldset
                  key={type}
                  className={styles.record}
                  aria-label={`${cat.name}の${label}`}
                >
                  <span className={styles.recordLabel}>
                    <ScaledIcon
                      icon={Icon}
                      className={styles.icon}
                      size={18}
                      aria-hidden="true"
                    />
                    {label}
                  </span>
                  <span className={styles.choices}>
                    <Checkbox
                      aria-label={`${label}を読む`}
                      isSelected={recordTypes?.has(type) ?? false}
                      onChange={(value) => onReadChange(type, value)}
                    >
                      読む
                    </Checkbox>
                    <Checkbox
                      aria-label={`${label}を書く`}
                      isSelected={writeTypes?.has(type) ?? false}
                      isDisabled={cat.memorial}
                      onChange={(value) => onWriteChange(type, value)}
                    >
                      書く
                    </Checkbox>
                  </span>
                </fieldset>
              );
            })}
          </fieldset>
        </DisclosurePanel>
      </Disclosure>
    </li>
  );
}

/**
 * 猫のすべての記録の種類の書き込みを変える。書き込みは読み取りを含むため、付けるときは
 * 猫とすべての記録の種類の読み取りにも付ける。外すときは書き込みだけを外し、読み取りは残す
 */
function setCatWrites(draft: CheckedState, catId: string, value: boolean) {
  if (value) {
    draft.cats.add(catId);
    draft.records.set(catId, new Set(PERMISSION_RECORD_TYPES));
  }
  draft.writes.set(catId, new Set(value ? PERMISSION_RECORD_TYPES : []));
}

/** 記録の種類の読み取りのチェックを変える。読み取りを外すと、書き込みも外す */
function setRead(
  draft: CheckedState,
  catId: string,
  type: PermissionRecordType,
  value: boolean,
) {
  const types = draft.records.get(catId) ?? new Set();
  toggle(types, type, value);
  draft.records.set(catId, types);
  if (!value) {
    draft.writes.get(catId)?.delete(type);
  }
}

function copySets<T>(map: Map<string, Set<T>>) {
  return new Map([...map].map(([key, values]) => [key, new Set(values)]));
}

function initialState(
  tree: PermissionTreeHousehold[],
  catalogOperations: CatalogOperation[],
): CheckedState {
  const state: CheckedState = {
    households: new Set(),
    cats: new Set(),
    records: new Map(),
    writes: new Map(),
    operations: new Map(),
    catalog: new Set(catalogOperations),
  };
  for (const household of tree) {
    if (household.checked) {
      state.households.add(household.id);
    }
    state.operations.set(household.id, new Set(household.operations));
    for (const cat of household.cats) {
      if (cat.checked) {
        state.cats.add(cat.id);
      }
      state.records.set(cat.id, new Set(cat.checkedRecordTypes));
      state.writes.set(cat.id, new Set(cat.writableRecordTypes));
    }
  }
  return state;
}

function isAllRecordsChecked(state: CheckedState, catId: string) {
  return (
    (state.records.get(catId)?.size ?? 0) === PERMISSION_RECORD_TYPES.length
  );
}

function isAllRecordsWritable(state: CheckedState, catId: string) {
  return (
    (state.writes.get(catId)?.size ?? 0) === PERMISSION_RECORD_TYPES.length
  );
}

function toggle<T>(set: Set<T>, value: T, on: boolean) {
  if (on) {
    set.add(value);
  } else {
    set.delete(value);
  }
}

/**
 * チェックの状態から、送る値を作る。読み取り・書き込み・操作のどれも、チェックが付いているものを
 * 許可したものとして送る。家のチェックを外したときは、その家の猫・記録の種類・操作も送らない。
 * 書き込み・操作は、読み取りにもチェックが付いているものだけを送る。
 * 共通のごはん商品の操作は家に属さないため、チェックが付いているものをそのまま送る
 */
export function toPermissions(
  tree: PermissionTreeHousehold[],
  state: CheckedState,
): AccessPermissions {
  const permissions: AccessPermissions = {
    readableHouseholdIds: [],
    readableCatIds: [],
    readableRecordTypes: {},
    writableRecordTypes: {},
    householdOperations: {},
    catalogOperations: CATALOG_OPERATIONS.filter((operation) =>
      state.catalog.has(operation),
    ),
  };
  for (const household of tree) {
    if (!state.households.has(household.id)) {
      continue;
    }
    permissions.readableHouseholdIds.push(household.id);
    const operations = state.operations.get(household.id);
    if (operations && operations.size > 0) {
      permissions.householdOperations[household.id] =
        HOUSEHOLD_OPERATIONS.filter((operation) => operations.has(operation));
    }
    for (const cat of household.cats) {
      if (!state.cats.has(cat.id)) {
        continue;
      }
      permissions.readableCatIds.push(cat.id);
      const types = state.records.get(cat.id);
      const readable = PERMISSION_RECORD_TYPES.filter((type) =>
        types?.has(type),
      );
      if (readable.length > 0) {
        permissions.readableRecordTypes[cat.id] = readable;
      }
      const writes = state.writes.get(cat.id);
      const writable = cat.memorial
        ? []
        : readable.filter((type) => writes?.has(type));
      if (writable.length > 0) {
        permissions.writableRecordTypes[cat.id] = writable;
      }
    }
  }
  return permissions;
}
