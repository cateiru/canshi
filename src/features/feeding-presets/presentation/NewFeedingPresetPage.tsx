"use client";

import { Breadcrumb, ButtonLink } from "@/components/ui";
import { toFoodProductOption } from "@/features/food-products/presentation/foodProductView";
import { withHouseholdId } from "@/features/food-products/presentation/paths";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { readFormHouseholdId } from "@/features/households/presentation/formHousehold";
import { findFilterHousehold } from "@/features/households/presentation/householdFilter";
import { Surface } from "@/features/shared/Surface";
import { FeedingPresetForm } from "./FeedingPresetForm";
import styles from "./FeedingPresetsPage.module.css";
import {
  CreateFeedingPresetDocument,
  NewFeedingPresetPageDocument,
} from "./feedingPresets.generated";
import { saveFeedingPreset } from "./saveFeedingPreset";

/** ごはんのプリセットの登録 */
export function NewFeedingPresetPage({
  householdId,
}: {
  /** URL で指定した家。プリセット一覧の家のまとまりから来たときに、その家を最初から選んでおく */
  householdId: string | string[] | undefined;
}) {
  const query = useGraphqlQuery(NewFeedingPresetPageDocument, {});
  const createFeedingPreset = useGraphqlMutation(CreateFeedingPresetDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const households = query.data.households.map((household) => ({
    ...household,
    foodProducts: household.foodProducts.map(toFoodProductOption),
  }));
  const householdWithProducts = households.find(
    ({ foodProducts }) => foodProducts.length > 0,
  );
  // 所属していない家の ID が指定された場合は、商品のある最初の家を選んでおく
  const defaultHousehold =
    findFilterHousehold(households, householdId) ??
    householdWithProducts ??
    null;

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "ごはんプリセット一覧", href: "/feeding-presets" },
          { label: "登録する" },
        ]}
      />

      <h1>ごはんプリセットを登録する</h1>
      {householdWithProducts ? (
        <FeedingPresetForm
          action={(_state, formData) =>
            saveFeedingPreset(formData, (input) =>
              createFeedingPreset({
                input: {
                  ...input,
                  householdId: readFormHouseholdId(formData) ?? "",
                },
              }),
            )
          }
          households={households}
          defaultHouseholdId={defaultHousehold?.id}
          submitLabel="登録する"
        />
      ) : (
        <Surface>
          <p>先にごはん商品を登録してください。</p>
          <ButtonLink
            href={withHouseholdId("/food-products/add", defaultHousehold)}
            variant="primary"
          >
            商品を登録する
          </ButtonLink>
        </Surface>
      )}
    </main>
  );
}
