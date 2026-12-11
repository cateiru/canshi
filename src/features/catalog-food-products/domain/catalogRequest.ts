import {
  LIFE_STAGE_LABEL,
  NUTRITION_TYPE_LABEL,
  TEXTURE_TYPE_LABEL,
} from "@/features/food-products/domain/labels";
import { INQUIRIES_PATH } from "@/features/inquiries/domain/inquiryNotification";
import {
  type CatalogSearchCriteria,
  hasAdvancedCriteria,
  parseCatalogSearchParams,
} from "./search";

/*
 * 共通のごはん商品の追加のリクエスト。検索して見つからなかった条件を、お問い合わせ（`inquiries`）の
 * 本文にして送ってもらう（`catalogRequestContactHref`・`catalogRequestInquiryBody`）
 */

/** 検索条件を 1 つでも指定しているか。条件なしの検索ではリクエストしない */
export function hasCatalogSearchCriteria(
  criteria: CatalogSearchCriteria,
): boolean {
  return criteria.keywords.length > 0 || hasAdvancedCriteria(criteria);
}

/**
 * 検索条件を、検索ページ（`/food-products/search`）の URL のクエリにする。項目の順番を
 * 固定し、未指定の条件は含めないため、同じ条件は同じ文字列になる。お問い合わせでリクエストする
 * ページの URL（`catalogRequestContactHref`）にも使う
 */
export function toCatalogSearchQuery(criteria: CatalogSearchCriteria): string {
  const params = new URLSearchParams();
  if (criteria.keywords.length > 0) {
    params.set("q", criteria.keywords.join(" "));
  }
  for (const key of [
    "manufacturer",
    "textureType",
    "nutritionType",
    "lifeStage",
    "targetBreed",
  ] as const) {
    const value = criteria[key];
    if (value != null) {
      params.set(key, value);
    }
  }
  return params.toString();
}

/** 指定した検索条件を、検索フォームの項目名を付けて、フォームの項目の順に並べる */
function catalogSearchCriteriaParts(criteria: CatalogSearchCriteria): string[] {
  const parts: string[] = [];
  if (criteria.keywords.length > 0) {
    parts.push(`キーワード：${criteria.keywords.join(" ")}`);
  }
  if (criteria.manufacturer) {
    parts.push(`メーカー名：${criteria.manufacturer}`);
  }
  if (criteria.textureType) {
    parts.push(`種類：${TEXTURE_TYPE_LABEL[criteria.textureType]}`);
  }
  if (criteria.nutritionType) {
    parts.push(`区分：${NUTRITION_TYPE_LABEL[criteria.nutritionType]}`);
  }
  if (criteria.lifeStage) {
    parts.push(`対象のねこ：${LIFE_STAGE_LABEL[criteria.lifeStage]}`);
  }
  if (criteria.targetBreed) {
    parts.push(`対象の猫種：${criteria.targetBreed}`);
  }
  return parts;
}

/**
 * お問い合わせのページ（`/contact`）で、共通のごはん商品のリクエストの本文を入れるためのクエリの名前。
 * 値は検索条件（`toCatalogSearchQuery`）で、ページは本文を条件から作り直す（本文そのものは受け取らない）
 */
export const CATALOG_REQUEST_CONTACT_PARAM = "catalogRequest";

/**
 * 検索して見つからなかった共通のごはん商品を、お問い合わせからリクエストするページの URL。
 * 開くと、検索条件を書いたお問い合わせの本文が入っている
 */
export function catalogRequestContactHref(
  criteria: CatalogSearchCriteria,
): string {
  const params = new URLSearchParams({
    [CATALOG_REQUEST_CONTACT_PARAM]: toCatalogSearchQuery(criteria),
  });
  return `${INQUIRIES_PATH}?${params}`;
}

/**
 * お問い合わせのページのクエリ（`CATALOG_REQUEST_CONTACT_PARAM`）から、リクエストする検索条件を読む。
 * 検索ページと同じ規則で読み直し、条件が 1 つもなければ null
 */
export function parseCatalogRequestContactParam(
  value: string | string[] | undefined,
): CatalogSearchCriteria | null {
  if (typeof value !== "string") {
    return null;
  }
  const criteria = parseCatalogSearchParams(
    Object.fromEntries(new URLSearchParams(value)),
  );
  return hasCatalogSearchCriteria(criteria) ? criteria : null;
}

/**
 * 共通のごはん商品をリクエストするお問い合わせの本文。ユーザーはそのまま送ればよいよう、
 * 追加してほしいことと検索した条件（1 行に 1 つ）を書く
 */
export function catalogRequestInquiryBody(
  criteria: CatalogSearchCriteria,
): string {
  return [
    "共通のごはん商品に、次の条件で検索して見つからなかった商品を追加してください。",
    "",
    ...catalogSearchCriteriaParts(criteria),
  ].join("\n");
}
