import type { Cat } from "@/db/schema";
import type { FormValues } from "@/features/external-access/presentation/operations/formValues";
import type { CatValues } from "../domain/cat";
import {
  type BirthDatePrecision,
  type CatFormFieldErrors,
  catFormSchema,
  resolveBirthDate,
} from "../domain/schema";

/** 猫の今の値を、生年月日を除いてフォームの値に直す。編集で省略された項目を、今の値のままにするのに使う */
export function toCatFormValues(cat: Cat): FormValues {
  return {
    name: cat.name,
    sex: cat.sex,
    breed: cat.breed ?? "",
    adoptedAt: cat.adoptedAt ?? "",
    neuterStatus: cat.neuterStatus ?? "",
    coatColor: cat.coatColor ?? "",
  };
}

/**
 * 生年月日（`YYYY-MM-DD`）とわかっている範囲を、猫のフォームの生年月日の入力欄の値に直す。
 * 年のみ・年月のみの場合は、フォームと同じく年・月の入力欄に分ける。日付の形が正しくなければ null
 */
export function toBirthDateFormValues(
  birthDate: string | null,
  precision: BirthDatePrecision,
): FormValues | null {
  const empty = { birthDatePrecision: precision, birthDate: "" };
  if (birthDate === null || precision === "day") {
    return { ...empty, birthDate: birthDate ?? "" };
  }
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(birthDate);
  if (!match) {
    return null;
  }
  return {
    ...empty,
    birthYear: match[1],
    birthMonth: precision === "month" ? String(Number(match[2])) : "",
  };
}

/** 猫のフォームの値を確かめ、保存する項目にする。画面（Server Action）と GraphQL の両方から使う */
export function parseCatForm(
  values: FormValues,
):
  | { success: true; data: CatValues }
  | { success: false; fieldErrors: CatFormFieldErrors } {
  const parsed = catFormSchema.safeParse(values);
  if (!parsed.success) {
    return { success: false, fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const birth = resolveBirthDate(parsed.data);
  if (!birth.success) {
    return birth;
  }
  return {
    success: true,
    data: {
      name: parsed.data.name,
      sex: parsed.data.sex,
      birthDate: birth.data.birthDate,
      birthDatePrecision: birth.data.birthDatePrecision,
      breed: parsed.data.breed ?? null,
      adoptedAt: parsed.data.adoptedAt ?? null,
      neuterStatus: parsed.data.neuterStatus ?? null,
      coatColor: parsed.data.coatColor ?? null,
    },
  };
}
