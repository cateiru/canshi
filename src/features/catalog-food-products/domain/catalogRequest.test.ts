import { describe, expect, it } from "vitest";
import { INQUIRY_MESSAGE_MAX_LENGTH } from "@/features/inquiries/domain/schema";
import {
  CATALOG_REQUEST_CONTACT_PARAM,
  catalogRequestContactHref,
  catalogRequestInquiryBody,
  hasCatalogSearchCriteria,
  parseCatalogRequestContactParam,
  toCatalogSearchQuery,
} from "./catalogRequest";
import { parseCatalogSearchParams } from "./search";

const criteria = (params: Record<string, string>) =>
  parseCatalogSearchParams(params);

describe("toCatalogSearchQuery", () => {
  it("項目の順番を固定し、未指定の条件は含めない", () => {
    expect(
      toCatalogSearchQuery(
        criteria({
          targetBreed: "マンチカン",
          textureType: "wet",
          q: " まぐろ  カリカリ ",
        }),
      ),
    ).toBe(
      "q=%E3%81%BE%E3%81%90%E3%82%8D+%E3%82%AB%E3%83%AA%E3%82%AB%E3%83%AA&textureType=wet&targetBreed=%E3%83%9E%E3%83%B3%E3%83%81%E3%82%AB%E3%83%B3",
    );
    expect(toCatalogSearchQuery(criteria({}))).toBe("");
  });

  it("検索ページで読み直すと、同じ検索条件になる", () => {
    const original = criteria({
      q: "まぐろ",
      manufacturer: "いなば",
      textureType: "dry",
      nutritionType: "complete",
      lifeStage: "senior",
      targetBreed: "ペルシャ",
    });
    expect(
      parseCatalogSearchParams(
        Object.fromEntries(new URLSearchParams(toCatalogSearchQuery(original))),
      ),
    ).toEqual(original);
  });
});

describe("hasCatalogSearchCriteria", () => {
  it("キーワードか詳しい条件を 1 つでも指定しているか", () => {
    expect(hasCatalogSearchCriteria(criteria({}))).toBe(false);
    expect(hasCatalogSearchCriteria(criteria({ q: "  " }))).toBe(false);
    expect(hasCatalogSearchCriteria(criteria({ q: "まぐろ" }))).toBe(true);
    expect(hasCatalogSearchCriteria(criteria({ textureType: "wet" }))).toBe(
      true,
    );
  });
});

/** お問い合わせのページの URL のクエリを、ページと同じく 1 つの値として読む */
function readContactParam(href: string) {
  const url = new URL(href, "https://canshi.app");
  return url.searchParams.get(CATALOG_REQUEST_CONTACT_PARAM) ?? undefined;
}

describe("catalogRequestContactHref", () => {
  it("お問い合わせのページを、検索条件を付けて開く", () => {
    const href = catalogRequestContactHref(
      criteria({ q: "まぐろ", textureType: "wet" }),
    );
    expect(href).toBe(
      "/contact?catalogRequest=q%3D%25E3%2581%25BE%25E3%2581%2590%25E3%2582%258D%26textureType%3Dwet",
    );
  });

  it("お問い合わせのページで読み直すと、同じ検索条件になる", () => {
    const original = criteria({
      q: "まぐろ カリカリ",
      manufacturer: "いなば",
      textureType: "dry",
      nutritionType: "complete",
      lifeStage: "senior",
      targetBreed: "ペルシャ",
    });
    expect(
      parseCatalogRequestContactParam(
        readContactParam(catalogRequestContactHref(original)),
      ),
    ).toEqual(original);
  });
});

describe("parseCatalogRequestContactParam", () => {
  it("検索ページと同じ規則で読み直し、選択肢にない値は使わない", () => {
    expect(
      parseCatalogRequestContactParam("q=まぐろ&textureType=unknown"),
    ).toEqual(criteria({ q: "まぐろ" }));
  });

  it("条件が 1 つもないか、値が 1 つでなければ null", () => {
    expect(parseCatalogRequestContactParam(undefined)).toBeNull();
    expect(parseCatalogRequestContactParam("")).toBeNull();
    expect(parseCatalogRequestContactParam("q=++")).toBeNull();
    expect(parseCatalogRequestContactParam("householdId=home")).toBeNull();
    expect(
      parseCatalogRequestContactParam(["q=まぐろ", "q=かつお"]),
    ).toBeNull();
  });
});

describe("catalogRequestInquiryBody", () => {
  it("追加してほしいことと、指定した条件を 1 行に 1 つ書く", () => {
    expect(
      catalogRequestInquiryBody(
        criteria({
          q: "まぐろ カリカリ",
          manufacturer: "いなば",
          textureType: "wet",
          nutritionType: "general",
          lifeStage: "kitten",
          targetBreed: "マンチカン",
        }),
      ),
    ).toBe(
      [
        "共通のごはん商品に、次の条件で検索して見つからなかった商品を追加してください。",
        "",
        "キーワード：まぐろ カリカリ",
        "メーカー名：いなば",
        "種類：ウェット",
        "区分：一般食",
        "対象のねこ：キトン",
        "対象の猫種：マンチカン",
      ].join("\n"),
    );
  });

  it("どの条件も上限の長さでも、お問い合わせで送れる長さに収まる", () => {
    const long = "あ".repeat(200);
    const body = catalogRequestInquiryBody(
      criteria({
        q: long,
        manufacturer: long,
        textureType: "wet",
        nutritionType: "general",
        lifeStage: "kitten",
        targetBreed: long,
      }),
    );
    expect(body.length).toBeLessThanOrEqual(INQUIRY_MESSAGE_MAX_LENGTH);
  });
});
