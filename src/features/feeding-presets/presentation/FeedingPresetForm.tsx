"use client";

import { useState } from "react";
import { TbCheck, TbPlus, TbX } from "react-icons/tb";
import {
  Button,
  FormField,
  IconButton,
  Radio,
  RadioGroup,
  Select,
} from "@/components/ui";
import type { FoodProduct } from "@/db/schema";
import {
  type FeedingMode,
  GIVEN_AMOUNT_LEVELS,
  type GivenAmountLevel,
} from "@/db/schema/feeding-modes";
import { GIVEN_AMOUNT_LEVEL_LABEL } from "@/features/feeding-records/domain/labels";
import { ApproximateEstimate } from "@/features/feeding-records/presentation/ApproximateEstimate";
import { ApproximateSettings } from "@/features/feeding-records/presentation/ApproximateSettings";
import { toRateValues } from "@/features/feeding-records/presentation/approximateValues";
import {
  FeedingItemList,
  FeedingItemSlot,
} from "@/features/feeding-records/presentation/FeedingItemList";
import { FeedingModeField } from "@/features/feeding-records/presentation/FeedingModeField";
import { FoodProductImage } from "@/features/food-products/presentation/FoodProductImage";
import { HouseholdField } from "@/features/households/presentation/HouseholdField";
import { useSubmitActionState } from "@/features/navigation/useSubmitActionState";
import type { FeedingPresetWithItems } from "../infrastructure/queries";
import type { FeedingPresetFormState } from "./actions";
import styles from "./FeedingPresetForm.module.css";

// モードを切り替えても入力済みの値を失わないよう、両モードの値を行ごとに持つ
type ItemRow = {
  key: string;
  foodProductId: string;
  givenAmountG: string;
  givenAmountLevel: GivenAmountLevel;
  baseAmount: string;
  /** 「商品を追加する」で足した行か */
  isAdded?: boolean;
};

type FeedingPresetFormProps = {
  action: (
    state: FeedingPresetFormState,
    formData: FormData,
  ) => Promise<FeedingPresetFormState>;
  /** 選べる商品。明細にはプリセットと同じ家の商品だけを出す */
  foodProducts: FoodProduct[];
  /** 商品 ID → 商品画像の URL（画像のない商品は含まない） */
  foodProductImageUrls: Record<string, string>;
  preset?: FeedingPresetWithItems;
  /**
   * 登録先として選べる家（ユーザーが所属する家）。新規登録でだけ渡す。
   * 登録後は家を変えられない（明細の商品がプリセットと別の家の商品にならないようにするため）
   */
  households?: { id: string; name: string }[];
  /** 新規登録で最初から選んでおく家 */
  defaultHouseholdId?: string;
  submitLabel: string;
};

const initialState: FeedingPresetFormState = {};

function createEmptyRow(foodProductId: string): ItemRow {
  return {
    key: crypto.randomUUID(),
    foodProductId,
    givenAmountG: "",
    givenAmountLevel: "normal",
    baseAmount: "",
  };
}

export function FeedingPresetForm({
  action,
  foodProducts,
  foodProductImageUrls,
  preset,
  households,
  defaultHouseholdId,
  submitLabel,
}: FeedingPresetFormProps) {
  const [state, formAction, isPending] = useSubmitActionState(
    action,
    initialState,
  );

  const [householdId, setHouseholdId] = useState(
    preset?.householdId ?? defaultHouseholdId ?? households?.[0]?.id ?? "",
  );
  const householdFoodProducts = foodProducts.filter(
    (foodProduct) => foodProduct.householdId === householdId,
  );

  const [mode, setMode] = useState<FeedingMode>(preset?.mode ?? "strict");
  const [rates, setRates] = useState(() => toRateValues(preset));
  const [items, setItems] = useState<ItemRow[]>(() =>
    preset && preset.items.length > 0
      ? preset.items.map((item) => ({
          key: item.id,
          foodProductId: item.foodProductId,
          givenAmountG: item.givenAmountG?.toString() ?? "",
          givenAmountLevel: item.givenAmountLevel ?? "normal",
          baseAmount: item.baseAmount?.toString() ?? "",
        }))
      : [createEmptyRow(householdFoodProducts[0]?.id ?? "")],
  );

  const foodProductOptions = householdFoodProducts.map((foodProduct) => ({
    value: foodProduct.id,
    label: foodProduct.name,
  }));

  const findFoodProduct = (id: string) =>
    foodProducts.find((foodProduct) => foodProduct.id === id);

  const updateItem = (index: number, patch: Partial<ItemRow>) => {
    setItems((current) =>
      current.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  };

  const addItem = () => {
    setItems((current) => [
      ...current,
      {
        ...createEmptyRow(householdFoodProducts[0]?.id ?? ""),
        isAdded: true,
      },
    ]);
  };

  // 家を変えると選べる商品が変わるため、明細をその家の最初の商品 1 件に戻す
  const changeHousehold = (nextHouseholdId: string) => {
    setHouseholdId(nextHouseholdId);
    const firstProduct = foodProducts.find(
      (foodProduct) => foodProduct.householdId === nextHouseholdId,
    );
    setItems([createEmptyRow(firstProduct?.id ?? "")]);
  };

  const removeItem = (index: number) => {
    setItems((current) => current.filter((_, i) => i !== index));
  };

  return (
    <form action={formAction} className={styles.form}>
      {households ? (
        <HouseholdField
          households={households}
          value={householdId}
          onChange={changeHousehold}
          description="選んだ家のメンバーと、このプリセットを共有します。商品はこの家の商品から選びます。登録後は変えられません。"
          errorMessage={state.fieldErrors?.householdId?.[0]}
        />
      ) : null}
      {householdFoodProducts.length === 0 ? (
        <p className={styles.errorMessage}>
          この家には選べるごはん商品がありません。先に商品を登録するか、保管庫から戻してください。
        </p>
      ) : null}

      <FormField
        name="name"
        label="プリセット名"
        placeholder="夕ご飯"
        defaultValue={preset?.name}
        errorMessage={state.fieldErrors?.name?.[0]}
        isRequired
      />

      <FeedingModeField
        value={mode}
        onChange={setMode}
        errorMessage={state.fieldErrors?.mode?.[0]}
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
              givenAmountLabel="与える量"
            />
          ) : null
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
                aria-label={`商品 ${index + 1}`}
              >
                <div className={styles.productRow}>
                  <div className={styles.productImage}>
                    <FoodProductImage
                      name={selectedFoodProduct?.name ?? "商品"}
                      thumbnailUrl={foodProductImageUrls[item.foodProductId]}
                    />
                  </div>
                  <div className={styles.productSelect}>
                    <Select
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
                      title={`商品 ${index + 1}を削除`}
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

                {mode === "strict" ? (
                  <FormField
                    name={`items.${index}.givenAmountG`}
                    label={`与える量（${amountUnit}）`}
                    type="number"
                    inputMode="decimal"
                    value={item.givenAmountG}
                    onChange={(value) =>
                      updateItem(index, { givenAmountG: value })
                    }
                    errorMessage={itemErrors?.givenAmountG?.[0]}
                    isRequired
                  />
                ) : (
                  <div className={styles.levelField}>
                    <RadioGroup
                      name={`items.${index}.givenAmountLevel`}
                      label="与える量"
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
                    <ApproximateEstimate
                      baseAmount={item.baseAmount}
                      amountUnit={amountUnit}
                      rates={rates}
                      givenAmountLevel={item.givenAmountLevel}
                    />
                  </div>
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
        onPress={addItem}
        leftIcon={TbPlus}
      >
        商品を追加する
      </Button>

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
