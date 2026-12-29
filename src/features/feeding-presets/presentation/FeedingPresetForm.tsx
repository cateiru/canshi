import { type ReactNode, useState } from "react";
import { TbCheck, TbPlus, TbX } from "react-icons/tb";
import {
  Button,
  FormField,
  IconButton,
  Radio,
  RadioGroup,
  Select,
} from "@/components/ui";
import {
  type FeedingMode,
  GIVEN_AMOUNT_LEVELS,
  type GivenAmountLevel,
} from "@/db/schema/feeding-modes";
import { GIVEN_AMOUNT_LEVEL_LABEL } from "@/features/feeding-records/domain/labels";
import { ApproximateEstimate } from "@/features/feeding-records/presentation/ApproximateEstimate";
import { ApproximateSettings } from "@/features/feeding-records/presentation/ApproximateSettings";
import { toRateValues } from "@/features/feeding-records/presentation/approximateValues";
import { FeedingItemList } from "@/features/feeding-records/presentation/FeedingItemList";
import { FeedingModeField } from "@/features/feeding-records/presentation/FeedingModeField";
import { FoodProductImage } from "@/features/food-products/presentation/FoodProductImage";
import type { FoodProductOption } from "@/features/food-products/presentation/foodProductView";
import type { GraphqlFormState } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { HouseholdField } from "@/features/households/presentation/HouseholdField";
import { useSubmitActionState } from "@/features/navigation/useSubmitActionState";
import styles from "./FeedingPresetForm.module.css";
import type { FeedingPresetView } from "./feedingPresetView";
import { ReorderableItems } from "./ReorderableItems";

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
    state: GraphqlFormState,
    formData: FormData,
  ) => Promise<GraphqlFormState>;
  /**
   * プリセットの家と、選べる商品。新規登録では、登録先として選べる家（ユーザーが所属する家）をすべて渡す。
   * 編集では、プリセットの家だけを渡す。登録後は家を変えられない（明細の商品がプリセットと別の家の商品に
   * ならないようにするため）
   */
  households: { id: string; name: string; foodProducts: FoodProductOption[] }[];
  /** 編集するプリセット。省略すると新規登録になり、家を選べる */
  preset?: FeedingPresetView;
  /** 新規登録で最初から選んでおく家 */
  defaultHouseholdId?: string;
  submitLabel: string;
};

/** 商品ごとのエラーを、送った後に並べ替えたり消したりしても同じ商品に出せるよう、送ったときの並びを持つ */
type FormState = GraphqlFormState & { itemKeys?: string[] };

const initialState: FormState = {};

const ITEM_FIELDS = [
  "foodProductId",
  "givenAmountG",
  "givenAmountLevel",
  "baseAmount",
] as const;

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
  households,
  preset,
  defaultHouseholdId,
  submitLabel,
}: FeedingPresetFormProps) {
  const [householdId, setHouseholdId] = useState(
    defaultHouseholdId ?? households[0]?.id ?? "",
  );
  const foodProductsOf = (id: string) =>
    households.find((household) => household.id === id)?.foodProducts ?? [];
  const foodProducts = foodProductsOf(householdId);

  const [mode, setMode] = useState<FeedingMode>(preset?.mode ?? "strict");
  const [rates, setRates] = useState(() => toRateValues(preset));
  const [items, setItems] = useState<ItemRow[]>(() =>
    preset && preset.items.length > 0
      ? preset.items.map((item) => ({
          key: item.key,
          foodProductId: item.foodProductId,
          givenAmountG: item.givenAmountG?.toString() ?? "",
          givenAmountLevel: item.givenAmountLevel ?? "normal",
          baseAmount: item.baseAmount?.toString() ?? "",
        }))
      : [createEmptyRow(foodProducts[0]?.id ?? "")],
  );

  const [state, formAction, isPending] = useSubmitActionState<FormState>(
    async (previousState, formData) => {
      // つかんで動かした直後は、dnd-kit が元の場所に置いた写しの入力欄も、同じ名前でフォームに残っている。
      // 取り違えないよう、商品ごとの値は画面の状態から入れ直す
      items.forEach((item, index) => {
        for (const field of ITEM_FIELDS) {
          const name = `items.${index}.${field}`;
          if (formData.has(name)) {
            formData.set(name, item[field]);
          }
        }
      });
      return {
        ...(await action(previousState, formData)),
        itemKeys: items.map(({ key }) => key),
      };
    },
    initialState,
  );
  const itemErrorOf = (key: string, field: (typeof ITEM_FIELDS)[number]) =>
    state.fieldErrors?.[`items.${state.itemKeys?.indexOf(key)}.${field}`]?.[0];

  const foodProductOptions = foodProducts.map((foodProduct) => ({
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
        ...createEmptyRow(foodProducts[0]?.id ?? ""),
        isAdded: true,
      },
    ]);
  };

  // 家を変えると選べる商品が変わるため、明細をその家の最初の商品 1 件に戻す
  const changeHousehold = (nextHouseholdId: string) => {
    setHouseholdId(nextHouseholdId);
    setItems([createEmptyRow(foodProductsOf(nextHouseholdId)[0]?.id ?? "")]);
  };

  const removeItem = (index: number) => {
    setItems((current) => current.filter((_, i) => i !== index));
  };

  const moveItem = (from: number, to: number) => {
    setItems((current) =>
      current.toSpliced(from, 1).toSpliced(to, 0, current[from]),
    );
  };

  const renderItem = (
    item: ItemRow,
    index: number,
    { controls, isDragging }: { controls: ReactNode; isDragging: boolean },
  ) => {
    const errorOf = (field: (typeof ITEM_FIELDS)[number]) =>
      itemErrorOf(item.key, field);
    const selectedFoodProduct = findFoodProduct(item.foodProductId);
    // 量は商品の単位（g・ml）で入力する。商品が見つからないときは g にする
    const amountUnit = selectedFoodProduct?.amountUnit ?? "g";
    return (
      <fieldset
        className={styles.itemCard}
        aria-label={`商品 ${index + 1}`}
        data-dragging={isDragging || undefined}
      >
        {controls}
        <div className={styles.itemFields}>
          <div className={styles.productRow}>
            <div className={styles.productImage}>
              <FoodProductImage
                name={selectedFoodProduct?.name ?? "商品"}
                thumbnailUrl={selectedFoodProduct?.thumbnailUrl}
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
                errorMessage={errorOf("foodProductId")}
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
              onChange={(value) => updateItem(index, { givenAmountG: value })}
              errorMessage={errorOf("givenAmountG")}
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
                isInvalid={errorOf("givenAmountLevel") != null}
              >
                {GIVEN_AMOUNT_LEVELS.map((level) => (
                  <Radio key={level} value={level}>
                    {GIVEN_AMOUNT_LEVEL_LABEL[level]}
                  </Radio>
                ))}
              </RadioGroup>
              {errorOf("givenAmountLevel") ? (
                <p className={styles.errorMessage}>
                  {errorOf("givenAmountLevel")}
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
        </div>
      </fieldset>
    );
  };

  return (
    <form action={formAction} className={styles.form}>
      {preset ? null : (
        <HouseholdField
          households={households}
          value={householdId}
          onChange={changeHousehold}
          description="選んだ家のメンバーと、このプリセットを共有します。商品はこの家の商品から選びます。登録後は変えられません。"
          errorMessage={state.fieldErrors?.householdId?.[0]}
        />
      )}
      {foodProducts.length === 0 ? (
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
              items={items.map((item) => {
                const foodProduct = findFoodProduct(item.foodProductId);
                return {
                  key: item.key,
                  productName: foodProduct?.name,
                  amountUnit: foodProduct?.amountUnit ?? "g",
                  baseAmount: item.baseAmount,
                  errorMessage: itemErrorOf(item.key, "baseAmount"),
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
        <ReorderableItems
          items={items}
          getName={(item, index) =>
            findFoodProduct(item.foodProductId)?.name ?? `商品 ${index + 1}`
          }
          onMove={moveItem}
        >
          {renderItem}
        </ReorderableItems>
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
