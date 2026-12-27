import {
  type GraphqlFormState,
  submitGraphqlForm,
  toGraphqlFormErrors,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import type { SubmittedBirthDate } from "../domain/birthDate";
import type { CatValues } from "../domain/cat";
import {
  type AnniversaryDates,
  type MemorialFormFieldErrors,
  memorialFormSchema,
} from "../domain/memorial";
import { parseProfileImageChange } from "../domain/profileImageForm";
import {
  BIRTH_DATE_PRECISIONS,
  type CatFormFieldErrors,
  newCatFormSchema,
} from "../domain/schema";
import {
  readSubmittedCatChoices,
  type SubmittedCatChoices,
} from "../domain/submittedChoices";
import { parseCatForm } from "./formValues";

export type CatFormState = GraphqlFormState<CatFormFieldErrors> & {
  // 保存できずに戻したときに、送信した生年月日の入力欄と値を表示し直すための値
  submittedBirthDate?: SubmittedBirthDate;
  // 保存できずに戻したときに、性別・避妊・去勢・毛色の選択を保持するための値
  submittedChoices?: SubmittedCatChoices;
};

/** 登録のフォームの値を確かめて保存し、登録した猫の詳細へ移る。`create` は、登録した猫の ID を返す */
export async function saveNewCat(
  formData: FormData,
  create: (
    input: ReturnType<typeof toCatInput> & { householdId: string },
  ) => Promise<string>,
): Promise<CatFormState> {
  const profile = parseCatFormData(formData);
  const household = newCatFormSchema
    .pick({ householdId: true })
    .safeParse({ householdId: formData.get("householdId") });
  if (!profile.success || !household.success) {
    return withSubmittedValues(formData, {
      fieldErrors: {
        ...(profile.success ? {} : profile.fieldErrors),
        ...(household.success ? {} : household.error.flatten().fieldErrors),
      },
    });
  }
  try {
    const id = await create({ ...toCatInput(profile.data), ...household.data });
    return { redirectTo: `/cats/${id}` };
  } catch (error) {
    return withSubmittedValues(formData, toGraphqlFormErrors(error));
  }
}

/** 保存の結果のうち、フォームが使うもの */
type SavedCat = {
  /** プロフィールは保存できて、画像だけを保存できなかったときの理由 */
  mediaError?: { message: string } | null;
};

/** 編集のフォームの値を確かめて保存し、猫の詳細へ移る。画像だけ保存できなければ、その理由を出して画面に残る */
export async function saveCatProfile(
  catId: string,
  formData: FormData,
  update: (
    input: ReturnType<typeof toCatInput> & { profileImageId?: string | null },
  ) => Promise<SavedCat>,
): Promise<CatFormState> {
  const profile = parseCatFormData(formData);
  if (!profile.success) {
    return withSubmittedValues(formData, profile);
  }
  const image = parseProfileImageChange(formData);
  try {
    const { mediaError } = await update({
      ...toCatInput(profile.data),
      // 画像を変えないときは省略する
      ...(image.type === "set" && { profileImageId: image.assetId }),
      ...(image.type === "remove" && { profileImageId: null }),
    });
    return mediaError
      ? withSubmittedValues(formData, { formError: mediaError.message })
      : { redirectTo: `/cats/${catId}` };
  } catch (error) {
    return withSubmittedValues(formData, toGraphqlFormErrors(error));
  }
}

/** メモリーへ移すフォームの状態 */
export type MemorialFormState = GraphqlFormState<MemorialFormFieldErrors>;

/** メモリーへ移すフォームの値を確かめて保存し、猫の詳細へ移る */
export async function saveMemorial(
  cat: AnniversaryDates & { id: string },
  formData: FormData,
  memorialize: (memorialDate: string) => Promise<unknown>,
): Promise<MemorialFormState> {
  const parsed = memorialFormSchema(cat).safeParse({
    memorialDate: formData.get("memorialDate"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlForm(
    () => memorialize(parsed.data.memorialDate),
    `/cats/${cat.id}`,
  );
}

function parseCatFormData(formData: FormData) {
  return parseCatForm({
    name: formData.get("name"),
    sex: formData.get("sex"),
    birthDatePrecision: formData.get("birthDatePrecision"),
    birthDate: formData.get("birthDate"),
    birthYear: formData.get("birthYear"),
    birthMonth: formData.get("birthMonth"),
    breed: formData.get("breed"),
    adoptedAt: formData.get("adoptedAt"),
    neuterStatus: formData.get("neuterStatus"),
    coatColor: formData.get("coatColor"),
  });
}

/** プロフィールの値を GraphQL の入力にする。編集で空にした項目は、省略せずに null で送る */
function toCatInput({
  sex,
  birthDatePrecision,
  neuterStatus,
  coatColor,
  ...values
}: CatValues) {
  return {
    ...values,
    sex: toGraphqlEnum(sex),
    birthDatePrecision: birthDatePrecision && toGraphqlEnum(birthDatePrecision),
    neuterStatus: neuterStatus && toGraphqlEnum(neuterStatus),
    coatColor: coatColor && toGraphqlEnum(coatColor),
  };
}

function withSubmittedValues(
  formData: FormData,
  { fieldErrors, formError }: Pick<CatFormState, "fieldErrors" | "formError">,
): CatFormState {
  return {
    fieldErrors,
    formError,
    submittedBirthDate: readSubmittedBirthDate(formData),
    submittedChoices: readSubmittedCatChoices(formData),
  };
}

function readSubmittedBirthDate(formData: FormData): SubmittedBirthDate {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : undefined;
  };
  const precision = formData.get("birthDatePrecision");
  return {
    precision: BIRTH_DATE_PRECISIONS.find((value) => value === precision),
    birthDate: text("birthDate"),
    birthYear: text("birthYear"),
    birthMonth: text("birthMonth"),
  };
}
