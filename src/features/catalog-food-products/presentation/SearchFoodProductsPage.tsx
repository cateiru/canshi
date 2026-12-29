import { FoodProductIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbChevronRight } from "react-icons/tb";
import { addToast, Badge, Breadcrumb, ButtonLink } from "@/components/ui";
import type { CatalogPackageSize } from "@/db/schema";
import {
  catalogRequestContactHref,
  hasCatalogSearchCriteria,
} from "@/domain/catalog-food-products/catalogRequest";
import { formatPackageSize } from "@/domain/catalog-food-products/packageSizes";
import {
  CATALOG_SEARCH_LIMIT,
  type CatalogSearchCriteria,
  hasAdvancedCriteria,
} from "@/domain/catalog-food-products/search";
import {
  formatFoodProductTarget,
  kcalPer100Unit,
  NUTRITION_TYPE_LABEL,
  TEXTURE_TYPE_LABEL,
} from "@/domain/food-products/labels";
import { FoodProductImage } from "@/features/food-products/presentation/FoodProductImage";
import listStyles from "@/features/food-products/presentation/FoodProductsPage.module.css";
import { RestoreFoodProductDocument } from "@/features/food-products/presentation/foodProducts.generated";
import { NoHouseholdState } from "@/features/food-products/presentation/NoHouseholdState";
import {
  foodProductsBreadcrumbItems,
  withHouseholdId,
} from "@/features/food-products/presentation/paths";
import { RestoreFoodProductButton } from "@/features/food-products/presentation/RestoreFoodProductButton";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import {
  GraphqlRequestError,
  toToastMessage,
} from "@/features/graphql/presentation/client/request";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import {
  fromGraphqlEnum,
  toGraphqlEnum,
} from "@/features/graphql/presentation/enumValues";
import { findFilterHousehold } from "@/features/households/presentation/householdFilter";
import { ReplaceNavigation } from "@/features/navigation/ReplaceNavigation";
import type { SubmitRedirect } from "@/features/navigation/types";
import { Surface } from "@/features/shared/Surface";
import { AddCatalogFoodProductButton } from "./AddCatalogFoodProductButton";
import { CatalogSearchForm } from "./CatalogSearchForm";
import styles from "./SearchFoodProductsPage.module.css";
import {
  AddCatalogFoodProductDocument,
  SearchFoodProductsPageDocument,
  type SearchFoodProductsPageQueryVariables,
} from "./searchFoodProducts.generated";

/** 検索条件を GraphQL の引数にする */
function toCatalogFilter({
  keywords,
  textureType,
  nutritionType,
  lifeStage,
  ...criteria
}: CatalogSearchCriteria): SearchFoodProductsPageQueryVariables["filter"] {
  return {
    ...criteria,
    keyword: keywords.join(" "),
    textureType: textureType && toGraphqlEnum(textureType),
    nutritionType: nutritionType && toGraphqlEnum(nutritionType),
    lifeStage: lifeStage && toGraphqlEnum(lifeStage),
  };
}

type SearchFoodProductsPageProps = {
  /** URL で指定した検索条件 */
  criteria: CatalogSearchCriteria;
  /** URL で指定した追加先の家。指定して開いたときは、追加した後にその家の商品一覧へ戻す */
  householdId: string | string[] | undefined;
};

/** 共通のごはん商品を検索し、選んだ商品を家のごはん商品として追加する */
export function SearchFoodProductsPage({
  criteria,
  householdId,
}: SearchFoodProductsPageProps) {
  const query = useGraphqlQuery(SearchFoodProductsPageDocument, {
    filter: toCatalogFilter(criteria),
  });
  const addCatalogFoodProduct = useGraphqlMutation(
    AddCatalogFoodProductDocument,
  );
  const restoreFoodProduct = useGraphqlAction(
    RestoreFoodProductDocument,
    query.reload,
  );

  if (query.status !== "success") {
    return (
      <main className={listStyles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const {
    households,
    searchCatalogFoodProducts: { items, hasMore },
  } = query.data;
  const filterHousehold = findFilterHousehold(households, householdId);
  const household = filterHousehold ?? households[0];

  const add = async (
    id: string,
    size: CatalogPackageSize,
  ): Promise<SubmitRedirect> => {
    try {
      const { mediaError } = (
        await addCatalogFoodProduct({
          id,
          input: {
            householdId: household.id,
            packageAmountG: size.amountG,
            packageUnit: size.unit,
          },
        })
      ).addCatalogFoodProduct;
      if (mediaError) {
        addToast({ title: mediaError.message, color: "error" });
      }
      return { redirectTo: withHouseholdId("/food-products", filterHousehold) };
    } catch (error) {
      if (!(error instanceof GraphqlRequestError)) {
        throw error;
      }
      addToast({ title: toToastMessage(error), color: "error" });
      // 開いた後に、ほかの人が追加して保管庫に移していたときなどに、今の状態を出す
      void query.reload();
      return {};
    }
  };

  const addHref = withHouseholdId("/food-products/add", filterHousehold);
  const breadcrumb = (
    // 登録方法を選び直すときは検索ページを履歴に残さない（追加・保存の後に戻ると、
    // 登録を始めた画面に戻るようにする）
    <ReplaceNavigation href={addHref}>
      <Breadcrumb
        items={[
          ...foodProductsBreadcrumbItems(filterHousehold),
          { label: "登録する", href: addHref, replace: true },
          { label: "共通のごはん商品から探す" },
        ]}
      />
    </ReplaceNavigation>
  );

  if (!household) {
    return (
      <main className={listStyles.main}>
        {breadcrumb}
        <h1>共通のごはん商品から探す</h1>
        <NoHouseholdState />
      </main>
    );
  }

  // 条件を指定して検索したときは、候補の有無によらず、探している商品をその条件でお問い合わせから
  // リクエストできる（条件なしで開いた一覧は、お問い合わせに入れる手がかりがないためリクエストさせない）
  const requestLink = hasCatalogSearchCriteria(criteria) ? (
    <ButtonLink
      href={catalogRequestContactHref(criteria)}
      variant="secondary"
      rightIcon={TbChevronRight}
    >
      お問い合わせからリクエストする
    </ButtonLink>
  ) : null;

  return (
    <main className={listStyles.main} aria-busy={query.isPrevious || undefined}>
      {breadcrumb}
      <h1>共通のごはん商品から探す</h1>

      <CatalogSearchForm
        // 条件を変えて検索し直したときに、入力欄を URL の条件で作り直す
        key={JSON.stringify(criteria)}
        households={households}
        householdId={household.id}
        isHouseholdSpecified={filterHousehold != null}
        defaultValues={{
          q: criteria.keywords.join(" "),
          manufacturer: criteria.manufacturer ?? "",
          textureType: criteria.textureType,
          nutritionType: criteria.nutritionType,
          lifeStage: criteria.lifeStage,
          targetBreed: criteria.targetBreed ?? "",
        }}
        isAdvancedExpanded={hasAdvancedCriteria(criteria)}
      />

      <section
        aria-labelledby="catalog-results-heading"
        className={styles.results}
      >
        <h2 id="catalog-results-heading" className={styles.resultsHeading}>
          {items.length === 0
            ? "見つかりませんでした"
            : `${hasMore ? `${CATALOG_SEARCH_LIMIT}件以上` : `${items.length}件`}の候補`}
        </h2>
        {households.length > 1 ? (
          <p className={styles.note}>「{household.name}」に追加します。</p>
        ) : null}
        {hasMore ? (
          <p className={styles.note}>
            先頭の{CATALOG_SEARCH_LIMIT}
            件を表示しています。見つからないときは条件を絞り込んでください。
          </p>
        ) : null}

        {items.length === 0 ? (
          <Surface className={listStyles.emptyState}>
            <ScaledIcon icon={FoodProductIcon} aria-hidden="true" size={32} />
            <p>条件に合う共通のごはん商品はありませんでした。</p>
            <p>キーワードを変えるか、手動で入力して登録してください。</p>
            <div className={listStyles.emptyActions}>
              {/* 検索ページを履歴に残さない（保存した後に戻ると、登録を始めた画面に戻るようにする） */}
              <ReplaceNavigation
                href={withHouseholdId("/food-products/new", filterHousehold)}
              >
                <ButtonLink
                  href={withHouseholdId("/food-products/new", filterHousehold)}
                  replace
                  variant="primary"
                >
                  手動で入力する
                </ButtonLink>
              </ReplaceNavigation>
            </div>
            {requestLink ? (
              <div className={styles.request}>
                <p>
                  見つからない商品は、お問い合わせから共通のごはん商品への追加をリクエストできます。検索した条件を入れたお問い合わせの画面が開くので、そのまま送信してください。
                </p>
                {requestLink}
              </div>
            ) : null}
          </Surface>
        ) : (
          <ul className={styles.list}>
            {items.map((item) => {
              const amountUnit = fromGraphqlEnum(item.amountUnit);
              const target = formatFoodProductTarget({
                lifeStages: item.lifeStages.map((stage) =>
                  fromGraphqlEnum(stage),
                ),
                targetBreed: item.targetBreed,
              });
              const packageSizes = item.packageSizes.map((size) => ({
                size,
                label: formatPackageSize(size, amountUnit),
              }));
              const added = item.addedFoodProducts.find(
                (product) => product.household.id === household.id,
              );
              return (
                <li key={item.id}>
                  <article className={styles.card} aria-label={item.name}>
                    <FoodProductImage
                      name={item.name}
                      thumbnailUrl={item.image?.thumbnailUrl ?? item.image?.url}
                      loading="lazy"
                    />
                    <div className={styles.body}>
                      <h3 className={styles.name}>{item.name}</h3>
                      {item.manufacturer ? (
                        <p className={styles.meta}>{item.manufacturer}</p>
                      ) : null}
                      <p className={styles.meta}>
                        {
                          NUTRITION_TYPE_LABEL[
                            fromGraphqlEnum(item.nutritionType)
                          ]
                        }{" "}
                        ・{" "}
                        {TEXTURE_TYPE_LABEL[fromGraphqlEnum(item.textureType)]}{" "}
                        ・ {item.kcalPer100g}
                        {kcalPer100Unit(amountUnit)} ・{" "}
                        {packageSizes.map(({ label }) => label).join(" / ")}
                      </p>
                      {target ? (
                        <p className={styles.meta}>対象：{target}</p>
                      ) : null}
                    </div>
                    <div className={styles.action}>
                      {added?.archivedAt ? (
                        // 重ねて追加はできないため、保管庫にあることを伝えて、その場で戻せるようにする
                        <RestoreFoodProductButton
                          onRestore={() => restoreFoodProduct({ id: added.id })}
                          foodProductName={item.name}
                          label="保管庫から戻す"
                        />
                      ) : added ? (
                        <Badge color="success">追加済み</Badge>
                      ) : (
                        <AddCatalogFoodProductButton
                          onAdd={(size) => add(item.id, size)}
                          productName={item.name}
                          packageSizes={packageSizes}
                        />
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}

        {items.length > 0 && requestLink ? (
          <div className={styles.request}>
            <p>探している商品が見つかりませんか？</p>
            <p className={styles.note}>
              {/* 表示しきれなかった候補の中にあるかもしれないため、先に絞り込んでもらう */}
              {hasMore ? "条件を絞り込んでも見つからないときは、" : null}
              「お問い合わせからリクエストする」を押すと、共通のごはん商品への追加をリクエストできます。
            </p>
            {requestLink}
          </div>
        ) : null}
      </section>
    </main>
  );
}
