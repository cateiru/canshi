"use client";

import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import Link from "next/link";
import { useState } from "react";
import { TbCalendar, TbCheck, TbPlus, TbStack2, TbX } from "react-icons/tb";
import {
  Button,
  FormField,
  FormRow,
  HelpTooltip,
  IconButton,
  Radio,
  RadioGroup,
  Select,
  Textarea,
} from "@/components/ui";
import type { FoodProduct } from "@/db/schema";
import {
  type FeedingMode,
  GIVEN_AMOUNT_LEVELS,
  type GivenAmountLevel,
  LEFTOVER_LEVELS,
  type LeftoverLevel,
} from "@/db/schema/feeding-modes";
import {
  feedingPresetHelpHref,
  newFeedingPresetHref,
} from "@/features/feeding-presets/domain/labels";
import type {
  FeedingPresetItemWithProduct,
  FeedingPresetWithItems,
} from "@/features/feeding-presets/infrastructure/queries";
import { isArchivedFoodProduct } from "@/features/food-products/domain/foodProduct";
import { formatPackageAmount } from "@/features/food-products/domain/labels";
import { FoodProductImage } from "@/features/food-products/presentation/FoodProductImage";
import { useSubmitActionState } from "@/features/navigation/useSubmitActionState";
import { getLocalNowParts, splitDateTimeUtc } from "@/features/shared/datetime";
import {
  GIVEN_AMOUNT_LEVEL_LABEL,
  LEFTOVER_LEVEL_LABEL,
} from "../domain/labels";
import type { FeedingRecordWithItems } from "../infrastructure/queries";
import { ApproximateEstimate } from "./ApproximateEstimate";
import { ApproximateSettings } from "./ApproximateSettings";
import type { FeedingRecordFormState } from "./actions";
import { hasApproximateSettingsError, toRateValues } from "./approximateValues";
import { FeedingItemList, FeedingItemSlot } from "./FeedingItemList";
import { FeedingModeField } from "./FeedingModeField";
import styles from "./FeedingRecordForm.module.css";

// モードを切り替えても入力済みの値を失わないよう、両モードの値を行ごとに持つ
type ItemRow = {
  key: string;
  foodProductId: string;
  givenAmountG: string;
  leftoverAmountG: string;
  givenAmountLevel: GivenAmountLevel;
  leftoverLevel: LeftoverLevel;
  baseAmount: string;
  /** プリセットから入力した行か。入力されたことがわかるよう、カードを光らせる */
  isFromPreset?: boolean;
  /** 「商品を追加する」で足した行か */
  isAdded?: boolean;
};

type FeedingRecordFormProps = {
  action: (
    state: FeedingRecordFormState,
    formData: FormData,
  ) => Promise<FeedingRecordFormState>;
  /**
   * 選べる商品。編集では、記録がもともと使っている保管庫の商品も含む（それ以外の保管庫の商品は含まない）
   */
  foodProducts: FoodProduct[];
  /** 商品 ID → 商品画像の URL（画像のない商品は含まない） */
  foodProductImageUrls: Record<string, string>;
  /** 直近使用した商品の ID（新しい順）。先頭の商品を新規記録の初期選択にする */
  recentlyUsedFoodProductIds: string[];
  presets: FeedingPresetWithItems[];
  /**
   * プリセットのヘルプ・登録への導線を出すときの家の ID。指定するとプリセットの見出しに
   * ヘルプページ（そこからこの家のプリセットの登録・一覧へ進める）を開く「?」を出し、
   * プリセットがないときは、見出しと登録を勧める案内を出す
   */
  presetHouseholdId?: string;
  feedingRecord?: FeedingRecordWithItems;
  submitLabel: string;
};

const initialState: FeedingRecordFormState = {};

function createEmptyRow(foodProductId: string): ItemRow {
  return {
    key: crypto.randomUUID(),
    foodProductId,
    givenAmountG: "",
    leftoverAmountG: "0",
    givenAmountLevel: "normal",
    leftoverLevel: "none",
    baseAmount: "",
  };
}

// 残した量は毎回の実測値のため、常に0・完食で初期化する
function createPresetRow(item: FeedingPresetItemWithProduct): ItemRow {
  return {
    key: crypto.randomUUID(),
    foodProductId: item.foodProductId,
    givenAmountG: item.givenAmountG?.toString() ?? "",
    leftoverAmountG: "0",
    givenAmountLevel: item.givenAmountLevel ?? "normal",
    leftoverLevel: "none",
    baseAmount: item.baseAmount?.toString() ?? "",
    isFromPreset: true,
  };
}

export function FeedingRecordForm({
  action,
  foodProducts,
  foodProductImageUrls,
  recentlyUsedFoodProductIds,
  presets,
  presetHouseholdId,
  feedingRecord,
  submitLabel,
}: FeedingRecordFormProps) {
  const [state, formAction, isPending] = useSubmitActionState(
    action,
    initialState,
  );

  // 追加する行の初期選択。保管庫の商品は、もともと使っている行にだけ残し、新しい行では選んでおかない
  const firstFoodProductId =
    foodProducts.find((foodProduct) => !isArchivedFoodProduct(foodProduct))
      ?.id ?? "";
  const defaultFoodProductId =
    recentlyUsedFoodProductIds[0] ?? firstFoodProductId;

  const [mode, setMode] = useState<FeedingMode>(
    feedingRecord?.mode ?? "strict",
  );
  const [rates, setRates] = useState(() => toRateValues(feedingRecord));
  const [items, setItems] = useState<ItemRow[]>(() =>
    feedingRecord && feedingRecord.items.length > 0
      ? feedingRecord.items.map((item) => ({
          key: item.id,
          foodProductId: item.foodProductId,
          givenAmountG: item.givenAmountG?.toString() ?? "",
          leftoverAmountG: item.leftoverAmountG?.toString() ?? "0",
          givenAmountLevel: item.givenAmountLevel ?? "normal",
          leftoverLevel: item.leftoverLevel ?? "none",
          baseAmount: item.baseAmount?.toString() ?? "",
        }))
      : [createEmptyRow(defaultFoodProductId)],
  );

  // 最後に選んだプリセット。入力したことを読み上げで伝えるために持つ。
  // key は、同じプリセットを選び直したときも読み上げるために毎回変える
  const [applied, setApplied] = useState<{ key: string; name: string } | null>(
    null,
  );

  // new Date() を毎レンダリングで評価すると defaultValue が再レンダリング
  // のたびに変わってしまうため、マウント時に一度だけ計算する
  const [now] = useState(() => new Date());
  const { date: defaultDate, time: defaultTime } = feedingRecord?.occurredAt
    ? splitDateTimeUtc(feedingRecord.occurredAt)
    : getLocalNowParts(now);

  const foodProductOptions = foodProducts.map((foodProduct) => ({
    value: foodProduct.id,
    label: isArchivedFoodProduct(foodProduct)
      ? `${foodProduct.name}（保管庫）`
      : foodProduct.name,
  }));

  const findFoodProduct = (id: string) =>
    foodProducts.find((foodProduct) => foodProduct.id === id);

  const updateItem = (index: number, patch: Partial<ItemRow>) => {
    setItems((current) =>
      current.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  };

  const addItem = (foodProductId: string) => {
    setItems((current) => [
      ...current,
      { ...createEmptyRow(foodProductId), isAdded: true },
    ]);
  };

  const removeItem = (index: number) => {
    setItems((current) => current.filter((_, i) => i !== index));
  };

  // プリセットを選ぶと、記録方法と現在の商品行をプリセットの内容で置き換えて
  // フォームを自動でフィルインする。行の key も変わるため、選び直すたびにカードが光る
  const applyPreset = (preset: FeedingPresetWithItems) => {
    setMode(preset.mode);
    setRates(toRateValues(preset));
    setItems(preset.items.map(createPresetRow));
    setApplied({ key: crypto.randomUUID(), name: preset.name });
  };

  return (
    <form action={formAction} className={styles.form}>
      <section
        className={styles.dateSection}
        aria-labelledby="feeding-date-heading"
      >
        <h2 id="feeding-date-heading" className={styles.sectionHeading}>
          <ScaledIcon icon={TbCalendar} aria-hidden="true" size={18} />
          食事の日時
        </h2>
        <FormRow>
          <FormField
            name="occurredDate"
            label="日付"
            type="date"
            defaultValue={defaultDate}
            errorMessage={state.fieldErrors?.occurredDate?.[0]}
            isRequired
          />
          <FormField
            name="occurredTime"
            label="時刻"
            type="time"
            defaultValue={defaultTime}
            errorMessage={state.fieldErrors?.occurredTime?.[0]}
            isRequired
          />
        </FormRow>
      </section>

      {presets.length > 0 || presetHouseholdId ? (
        <div className={styles.quickSelect}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionHeading}>
              <ScaledIcon icon={TbStack2} aria-hidden="true" size={18} />
              プリセット
            </h2>
            {presetHouseholdId ? (
              <HelpTooltip
                aria-label="プリセットのヘルプ"
                label="「プリセット」とは？"
                href={feedingPresetHelpHref(presetHouseholdId)}
              />
            ) : null}
          </div>
          {presets.length > 0 ? (
            <div className={styles.quickSelectOptions}>
              {presets.map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  variant="secondary"
                  className={styles.quickSelectButton}
                  onPress={() => applyPreset(preset)}
                >
                  <span className={styles.quickSelectName}>{preset.name}</span>
                </Button>
              ))}
            </div>
          ) : presetHouseholdId ? (
            <p className={styles.presetEmpty}>
              プリセットがありません。登録すると複数の商品と与えた量を簡単に設定できます。
              <Link
                href={newFeedingPresetHref(presetHouseholdId)}
                className={styles.presetEmptyLink}
              >
                登録はこちら
              </Link>
            </p>
          ) : null}
          <p role="status" className={styles.srOnly}>
            {applied ? (
              <span key={applied.key}>
                プリセット「{applied.name}」の内容を入力しました
              </span>
            ) : null}
          </p>
        </div>
      ) : null}

      <FeedingModeField
        value={mode}
        onChange={setMode}
        errorMessage={state.fieldErrors?.mode?.[0]}
        isCollapsible
        settings={
          mode === "approximate" ? (
            <ApproximateSettings
              items={items.map((item, index) => {
                const foodProduct = findFoodProduct(item.foodProductId);
                return {
                  key: item.key,
                  productName: foodProduct?.name,
                  amountUnit: foodProduct?.amountUnit ?? "g",
                  baseAmount: item.baseAmount,
                  errorMessage:
                    state.fieldErrors?.itemErrors?.[index]?.baseAmount?.[0],
                };
              })}
              onChangeBaseAmount={(index, baseAmount) =>
                updateItem(index, { baseAmount })
              }
              rates={rates}
              onChangeRates={setRates}
              rateErrors={state.fieldErrors}
            />
          ) : null
        }
        settingsErrors={
          hasApproximateSettingsError(state.fieldErrors)
            ? state.fieldErrors
            : undefined
        }
      />

      <FeedingItemList>
        {items.map((item, index) => {
          const itemErrors = state.fieldErrors?.itemErrors?.[index];
          const selectedFoodProduct = findFoodProduct(item.foodProductId);
          // 量は商品の単位（g・ml）で入力する。商品が見つからないときは g にする
          const amountUnit = selectedFoodProduct?.amountUnit ?? "g";
          return (
            <FeedingItemSlot key={item.key} isAdded={item.isAdded}>
              <fieldset
                className={styles.itemCard}
                data-from-preset={item.isFromPreset ? "true" : undefined}
                aria-label={`商品 ${index + 1}`}
              >
                <div className={styles.productRow}>
                  <span className={styles.productImage}>
                    <FoodProductImage
                      name={selectedFoodProduct?.name ?? "商品"}
                      thumbnailUrl={foodProductImageUrls[item.foodProductId]}
                    />
                  </span>
                  <div className={styles.productSelect}>
                    <Select
                      className={styles.foodSelect}
                      name={`items.${index}.foodProductId`}
                      label="商品"
                      options={foodProductOptions}
                      selectedKey={item.foodProductId}
                      onSelectionChange={(key) =>
                        updateItem(index, { foodProductId: String(key) })
                      }
                      errorMessage={itemErrors?.foodProductId?.[0]}
                    />
                  </div>
                  {items.length > 1 ? (
                    <span
                      className={styles.removeAction}
                      title="この商品を削除"
                    >
                      <IconButton
                        icon={TbX}
                        className={styles.removeButton}
                        aria-label={`商品 ${index + 1}を削除`}
                        onPress={() => removeItem(index)}
                      />
                    </span>
                  ) : null}
                </div>

                {selectedFoodProduct ? (
                  <p className={styles.packageAmount}>
                    内容量: {formatPackageAmount(selectedFoodProduct)}
                  </p>
                ) : null}

                {mode === "strict" ? (
                  <FormRow>
                    <FormField
                      name={`items.${index}.givenAmountG`}
                      label={`与えた量（${amountUnit}）`}
                      type="number"
                      inputMode="decimal"
                      value={item.givenAmountG}
                      onChange={(value) =>
                        updateItem(index, { givenAmountG: value })
                      }
                      errorMessage={itemErrors?.givenAmountG?.[0]}
                      isRequired
                    />
                    <FormField
                      name={`items.${index}.leftoverAmountG`}
                      label={`残した量（${amountUnit}）`}
                      type="number"
                      inputMode="decimal"
                      value={item.leftoverAmountG}
                      onChange={(value) =>
                        updateItem(index, { leftoverAmountG: value })
                      }
                      errorMessage={itemErrors?.leftoverAmountG?.[0]}
                      isRequired
                    />
                  </FormRow>
                ) : (
                  <>
                    <FormRow>
                      <div className={styles.levelField}>
                        <RadioGroup
                          name={`items.${index}.givenAmountLevel`}
                          label="与えた量"
                          value={item.givenAmountLevel}
                          onChange={(value) =>
                            updateItem(index, {
                              givenAmountLevel: value as GivenAmountLevel,
                            })
                          }
                          isInvalid={itemErrors?.givenAmountLevel != null}
                        >
                          {GIVEN_AMOUNT_LEVELS.map((level) => (
                            <Radio key={level} value={level}>
                              {GIVEN_AMOUNT_LEVEL_LABEL[level]}
                            </Radio>
                          ))}
                        </RadioGroup>
                        {itemErrors?.givenAmountLevel?.[0] ? (
                          <p className={styles.errorMessage}>
                            {itemErrors.givenAmountLevel[0]}
                          </p>
                        ) : null}
                      </div>
                      <div className={styles.levelField}>
                        <RadioGroup
                          name={`items.${index}.leftoverLevel`}
                          label="残した量"
                          value={item.leftoverLevel}
                          onChange={(value) =>
                            updateItem(index, {
                              leftoverLevel: value as LeftoverLevel,
                            })
                          }
                          isInvalid={itemErrors?.leftoverLevel != null}
                        >
                          {LEFTOVER_LEVELS.map((level) => (
                            <Radio key={level} value={level}>
                              {LEFTOVER_LEVEL_LABEL[level]}
                            </Radio>
                          ))}
                        </RadioGroup>
                        {itemErrors?.leftoverLevel?.[0] ? (
                          <p className={styles.errorMessage}>
                            {itemErrors.leftoverLevel[0]}
                          </p>
                        ) : null}
                      </div>
                    </FormRow>
                    <ApproximateEstimate
                      baseAmount={item.baseAmount}
                      amountUnit={amountUnit}
                      rates={rates}
                      givenAmountLevel={item.givenAmountLevel}
                      leftoverLevel={item.leftoverLevel}
                    />
                  </>
                )}
              </fieldset>
            </FeedingItemSlot>
          );
        })}
      </FeedingItemList>

      {state.fieldErrors?.items?.[0] ? (
        <p className={styles.errorMessage}>{state.fieldErrors.items[0]}</p>
      ) : null}

      <Button
        type="button"
        variant="secondary"
        className={styles.addButton}
        onPress={() => addItem(firstFoodProductId)}
        leftIcon={TbPlus}
      >
        商品を追加する
      </Button>

      <Textarea
        name="memo"
        label="備考"
        rows={3}
        defaultValue={feedingRecord?.memo ?? ""}
        errorMessage={state.fieldErrors?.memo?.[0]}
      />

      {state.formError ? (
        <p className={styles.errorMessage}>{state.formError}</p>
      ) : null}

      <Button
        type="submit"
        variant="primary"
        isDisabled={isPending}
        leftIcon={TbCheck}
      >
        {isPending ? "保存中..." : submitLabel}
      </Button>
    </form>
  );
}
