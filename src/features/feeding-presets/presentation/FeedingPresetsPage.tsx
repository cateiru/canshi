import { FeedingPresetIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbPencil, TbPlus } from "react-icons/tb";
import { Badge, Breadcrumb, ButtonLink, IconButtonLink } from "@/components/ui";
import {
  FEEDING_MODE_LABEL,
  GIVEN_AMOUNT_LEVEL_LABEL,
} from "@/features/feeding-records/domain/labels";
import { FoodProductImage } from "@/features/food-products/presentation/FoodProductImage";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlDelete } from "@/features/graphql/presentation/client/useGraphqlDelete";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { HouseholdSections } from "@/features/households/presentation/HouseholdSections";
import {
  findFilterHousehold,
  householdSettingsBreadcrumbItems,
} from "@/features/households/presentation/householdFilter";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { newFeedingPresetHref } from "../domain/labels";
import styles from "./FeedingPresetsPage.module.css";
import {
  DeleteFeedingPresetDocument,
  FeedingPresetsPageDocument,
  ReorderFeedingPresetsDocument,
} from "./feedingPresets.generated";
import { toFeedingPresetView } from "./feedingPresetView";
import { ReorderFeedingPresetsButton } from "./ReorderFeedingPresetsButton";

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
              <div className={styles.group}>
                {items.length > 1 ? (
                  <div className={styles.groupActions}>
                    <ReorderFeedingPresetsButton
                      presets={items}
                      onReorder={(ids) =>
                        reorderFeedingPresets({
                          householdId: household.id,
                          ids,
                        })
                      }
                    />
                  </div>
                ) : null}
                <ul className={styles.list}>
                  {items.map((preset) => (
                    <li key={preset.id}>
                      <article
                        className={styles.preset}
                        aria-label={preset.name}
                      >
                        <div className={styles.presetHeader}>
                          <h2 className={styles.presetName}>{preset.name}</h2>
                          {preset.mode === "approximate" ? (
                            <Badge color="info">
                              {FEEDING_MODE_LABEL[preset.mode]}
                            </Badge>
                          ) : null}
                        </div>
                        <dl className={styles.details}>
                          {preset.items.map((item) => (
                            <div key={item.key} className={styles.product}>
                              <dt className={styles.productName}>
                                <FoodProductImage
                                  name={item.foodProductName}
                                  thumbnailUrl={item.thumbnailUrl}
                                />
                                <span>{item.foodProductName}</span>
                              </dt>
                              <dd>
                                {preset.mode === "approximate" ? (
                                  <>
                                    {item.givenAmountLevel
                                      ? GIVEN_AMOUNT_LEVEL_LABEL[
                                          item.givenAmountLevel
                                        ]
                                      : "-"}
                                    {item.baseAmount == null ? null : (
                                      <span>
                                        （基準量 {item.baseAmount}
                                        {item.amountUnit}）
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    {item.givenAmountG}
                                    <span>{item.amountUnit}</span>
                                  </>
                                )}
                              </dd>
                            </div>
                          ))}
                        </dl>
                        <div className={styles.cardActions}>
                          <IconButtonLink
                            href={`/feeding-presets/${preset.id}/edit`}
                            icon={TbPencil}
                            aria-label="編集する"
                            title="編集する"
                          />
                          <DeleteRecordButton
                            action={() =>
                              deleteFeedingPreset({ id: preset.id })
                            }
                            title="プリセットの削除"
                            description={`「${preset.name}」を削除しますか？この操作は取り消せません。`}
                            iconOnly
                          />
                        </div>
                      </article>
                    </li>
                  ))}
                </ul>
              </div>
            )
          }
        </HouseholdSections>
      )}
    </main>
  );
}
