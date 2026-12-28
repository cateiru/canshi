import { FeedingPresetIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbPlus } from "react-icons/tb";
import { Breadcrumb, ButtonLink } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlDelete } from "@/features/graphql/presentation/client/useGraphqlDelete";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { HouseholdSections } from "@/features/households/presentation/HouseholdSections";
import {
  findFilterHousehold,
  householdSettingsBreadcrumbItems,
} from "@/features/households/presentation/householdFilter";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { newFeedingPresetHref } from "../domain/labels";
import { FeedingPresetGroup } from "./FeedingPresetGroup";
import styles from "./FeedingPresetsPage.module.css";
import {
  DeleteFeedingPresetDocument,
  FeedingPresetsPageDocument,
  ReorderFeedingPresetsDocument,
} from "./feedingPresets.generated";
import { toFeedingPresetView } from "./feedingPresetView";

/** 家ごとの開閉状態を保存する localStorage のキー */
function householdExpandedStorageKey(householdId: string) {
  return `canshi:feeding-presets-household-expanded:${householdId}`;
}

/** ごはんのプリセットの一覧 */
export function FeedingPresetsPage({
  householdId,
}: {
  /** URL で指定した家。家の詳細設定から来たときは、その家のプリセットだけを表示する */
  householdId: string | string[] | undefined;
}) {
  const query = useGraphqlQuery(FeedingPresetsPageDocument, {});
  const deleteFeedingPreset = useGraphqlDelete(
    DeleteFeedingPresetDocument,
    query.reload,
  );
  const reorderFeedingPresets = useGraphqlAction(
    ReorderFeedingPresetsDocument,
    query.reload,
  );

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { households } = query.data;
  const filterHousehold = findFilterHousehold(households, householdId);
  const groups = (filterHousehold ? [filterHousehold] : households).map(
    (household) => ({
      household,
      items: household.feedingPresets.map(toFeedingPresetView),
    }),
  );

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={
          filterHousehold
            ? householdSettingsBreadcrumbItems(
                filterHousehold,
                "ごはんプリセット一覧",
              )
            : [
                { label: "トップ", href: "/cats" },
                { label: "設定", href: "/settings" },
                { label: "ごはんプリセット一覧" },
              ]
        }
      />

      <div className={styles.header}>
        <RecordPageHeading icon={FeedingPresetIcon}>
          ごはんプリセット一覧
        </RecordPageHeading>
        <ButtonLink
          href={
            filterHousehold
              ? newFeedingPresetHref(filterHousehold.id)
              : "/feeding-presets/new"
          }
          variant="primary"
          leftIcon={TbPlus}
        >
          プリセットを登録する
        </ButtonLink>
      </div>

      {groups.length === 0 ? (
        <Surface className={styles.emptyState}>
          <ScaledIcon icon={FeedingPresetIcon} aria-hidden="true" size={32} />
          <p>所属している家がありません。</p>
          <p>
            プリセットを登録するには家が必要です。設定の「家の設定」から家を作成してください。
          </p>
        </Surface>
      ) : (
        <HouseholdSections
          groups={groups}
          storageKey={householdExpandedStorageKey}
          countLabel={(count) => `${count}件`}
          className={styles.households}
        >
          {({ household, items }) =>
            items.length === 0 ? (
              <Surface className={styles.emptyState}>
                <ScaledIcon
                  icon={FeedingPresetIcon}
                  aria-hidden="true"
                  size={32}
                />
                <p>まだプリセットが登録されていません。</p>
                <div className={styles.emptyActions}>
                  {/* 登録画面でこの家を最初から選んでおく */}
                  <ButtonLink
                    href={newFeedingPresetHref(household.id)}
                    variant="primary"
                  >
                    最初のプリセットを登録する
                  </ButtonLink>
                </div>
              </Surface>
            ) : (
              <FeedingPresetGroup
                presets={items}
                onDelete={(id) => deleteFeedingPreset({ id })}
                onReorder={(ids) =>
                  reorderFeedingPresets({ householdId: household.id, ids })
                }
              />
            )
          }
        </HouseholdSections>
      )}
    </main>
  );
}
