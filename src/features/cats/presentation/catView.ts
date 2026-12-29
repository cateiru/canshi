import type { Cat } from "@/domain/entity/cat";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import type { CatProfileFieldsFragment } from "./cats.generated";

/** 画面の部品が受け取る、猫のプロフィール */
export type CatView = Pick<
  Cat,
  | "id"
  | "name"
  | "sex"
  | "birthDate"
  | "birthDatePrecision"
  | "breed"
  | "adoptedAt"
  | "neuterStatus"
  | "coatColor"
  | "memorialDate"
  | "profileMediaAssetId"
>;

/** GraphQL で読んだ値を、画面の部品が受け取る形にする */
export function toCatView({
  sex,
  birthDatePrecision,
  neuterStatus,
  coatColor,
  profileImage,
  ...cat
}: CatProfileFieldsFragment): CatView {
  return {
    ...cat,
    sex: fromGraphqlEnum(sex),
    birthDatePrecision: fromGraphqlEnum(birthDatePrecision),
    neuterStatus: neuterStatus && fromGraphqlEnum(neuterStatus),
    coatColor: coatColor && fromGraphqlEnum(coatColor),
    profileMediaAssetId: profileImage?.id ?? null,
  };
}
