import { Breadcrumb } from "@/components/ui";
import { toFoodProductOption } from "@/presentation/food-products/foodProductView";
import { GraphqlQueryFallback } from "@/presentation/graphql/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/presentation/graphql/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/presentation/graphql/client/useGraphqlQuery";
import { notFound } from "@/presentation/navigation/router";
import { FeedingPresetForm } from "./FeedingPresetForm";
import styles from "./FeedingPresetsPage.module.css";
import {
  EditFeedingPresetPageDocument,
  UpdateFeedingPresetDocument,
} from "./feedingPresets.generated";
import { toFeedingPresetView } from "./feedingPresetView";
import { saveFeedingPreset } from "./saveFeedingPreset";

/** ごはんのプリセットの編集 */
export function EditFeedingPresetPage({ presetId }: { presetId: string }) {
  const query = useGraphqlQuery(
    EditFeedingPresetPageDocument,
    { id: presetId },
    { forEditing: true },
  );
  const updateFeedingPreset = useGraphqlMutation(UpdateFeedingPresetDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  if (!query.data.feedingPreset) {
    notFound();
  }
  const { household, ...preset } = query.data.feedingPreset;

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "ごはんプリセット一覧", href: "/feeding-presets" },
          { label: "編集する" },
        ]}
      />

      <h1>ごはんプリセットを編集する</h1>
      <FeedingPresetForm
        action={(_state, formData) =>
          saveFeedingPreset(formData, (input) =>
            updateFeedingPreset({ id: preset.id, input }),
          )
        }
        households={[
          {
            ...household,
            foodProducts: household.foodProducts.map(toFoodProductOption),
          },
        ]}
        preset={toFeedingPresetView(preset)}
        submitLabel="更新する"
      />
    </main>
  );
}
