import { CalorieIcon, FeedingIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { notFound } from "next/navigation";
import { TbCalendarEvent, TbClock, TbPencil, TbPlus } from "react-icons/tb";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  IconButtonLink,
  Pagination,
  RecordCard,
  RecordEmptyState,
} from "@/components/ui";
import { getAccessibleCat } from "@/features/auth/presentation/session";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { catPageMetadata } from "@/features/cats/presentation/catPageMetadata";
import {
  listIntakeTotals,
  sumFeedingTotals,
} from "@/features/feeding-records/domain/calculations";
import {
  FEEDING_INTAKE_LABEL,
  FEEDING_MODE_LABEL,
  formatFeedingItemAmounts,
} from "@/features/feeding-records/domain/labels";
import { listFeedingRecords } from "@/features/feeding-records/infrastructure/queries";
import { deleteFeedingRecordAction } from "@/features/feeding-records/presentation/actions";
import { toFeedingChartPoints } from "@/features/feeding-records/presentation/chart";
import { FeedingChart } from "@/features/feeding-records/presentation/FeedingChart";
import { groupRecordsByDate } from "@/features/feeding-records/presentation/groupByDate";
import { FEEDING_INTAKE_ICON } from "@/features/feeding-records/presentation/intakeIcons";
import { listFoodProductImageUrls } from "@/features/food-products/infrastructure/queries";
import { FoodProductImage } from "@/features/food-products/presentation/FoodProductImage";
import { loadRecordContributors } from "@/features/record-contributors/presentation/load";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import {
  formatDateHeadingUtc,
  formatDateTimeUtc,
  getNaiveUtcNow,
  getRelativeDayLabelUtc,
  splitDateTimeUtc,
} from "@/features/shared/datetime";
import {
  buildPageHref,
  paginate,
  parsePageParam,
} from "@/features/shared/pagination";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { recordIconTransition } from "@/features/shared/recordIconTransition";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const generateMetadata = catPageMetadata(
  (catName) => `${catName}のごはん記録`,
);

type FeedingRecordsPageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function FeedingRecordsPage({
  params,
  searchParams,
}: FeedingRecordsPageProps) {
  const { catId } = await params;
  const cat = await getAccessibleCat(catId);

  if (!cat) {
    notFound();
  }
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  const records = await listFeedingRecords(catId);
  const { page: pageParam } = await searchParams;
  const {
    items: pagedRecords,
    page,
    totalPages,
  } = paginate(records, parsePageParam(pageParam));
  const contributorsByRecordId = await loadRecordContributors(
    "feeding_record",
    pagedRecords.map((record) => record.id),
  );
  // ページの境目で同じ日の記録が前後のページに分かれることがある
  const dateGroups = groupRecordsByDate(pagedRecords);
  // あいまいモードの記録はグラフに含めないため、点が無ければグラフ自体を出さない
  const chartPoints = toFeedingChartPoints(records);
  const now = getNaiveUtcNow();
  const foodProductImageUrls = await listFoodProductImageUrls([
    ...new Set(
      pagedRecords.flatMap((record) =>
        record.items.map((item) => item.foodProductId),
      ),
    ),
  ]);

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "ごはん記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading
          icon={FeedingIcon}
          iconTransition={recordIconTransition("feeding-records")}
        >
          {cat.name}のごはん記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/feeding-records/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            記録する
          </ButtonLink>
        )}
      </div>

      {chartPoints.length > 0 && (
        <FeedingChart points={chartPoints} now={now.toISOString()} />
      )}

      {records.length === 0 ? (
        <RecordEmptyState
          icon={FeedingIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/feeding-records/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだごはん記録がありません。
        </RecordEmptyState>
      ) : (
        <ul className={styles.list}>
          {dateGroups.map((group) => (
            <li key={group.dateKey} className={styles.dateGroup}>
              <div className={styles.dateHeader}>
                <span className={styles.dateIcon}>
                  <ScaledIcon
                    icon={TbCalendarEvent}
                    aria-hidden="true"
                    size={22}
                  />
                </span>
                <h2 className={styles.dateHeading}>
                  <time dateTime={group.dateKey}>
                    {formatDateHeadingUtc(group.records[0].occurredAt)}
                  </time>
                  {getRelativeDayLabelUtc(group.dateKey, now) && (
                    <span className={styles.relativeDate}>
                      {getRelativeDayLabelUtc(group.dateKey, now)}
                    </span>
                  )}
                </h2>
                <Badge color="accent" className={styles.recordCount}>
                  {group.records.length}件の記録
                </Badge>
              </div>
              <ul className={styles.dateRecords}>
                {group.records.map((record) => {
                  const totals = sumFeedingTotals(record.items);

                  return (
                    <li key={record.id}>
                      <RecordCard
                        aria-label={formatDateTimeUtc(record.occurredAt)}
                      >
                        <div className={styles.recordHeader}>
                          <h3 className={styles.recordDate}>
                            <ScaledIcon
                              icon={TbClock}
                              aria-hidden="true"
                              size={18}
                            />
                            <time dateTime={record.occurredAt.toISOString()}>
                              {splitDateTimeUtc(record.occurredAt).time}
                            </time>
                            {record.mode === "approximate" ? (
                              <Badge color="info">
                                {FEEDING_MODE_LABEL[record.mode]}
                              </Badge>
                            ) : null}
                          </h3>
                          <div className={styles.cardActions}>
                            <RecordContributors
                              contributors={contributorsByRecordId.get(
                                record.id,
                              )}
                            />
                            {readOnly ? null : (
                              <>
                                <IconButtonLink
                                  href={`/cats/${catId}/feeding-records/${record.id}/edit`}
                                  icon={TbPencil}
                                  aria-label="編集する"
                                  title="編集する"
                                />
                                <DeleteRecordButton
                                  action={deleteFeedingRecordAction.bind(
                                    null,
                                    catId,
                                    record.id,
                                  )}
                                  title="ごはん記録の削除"
                                  description="このごはん記録を削除しますか？この操作は取り消せません。"
                                  iconOnly
                                />
                              </>
                            )}
                          </div>
                        </div>
                        <ul className={styles.itemsList}>
                          {record.items.map((item) => {
                            const amounts = formatFeedingItemAmounts(
                              record.mode,
                              item,
                            );
                            return (
                              <li key={item.id} className={styles.product}>
                                <span className={styles.productImage}>
                                  <FoodProductImage
                                    name={item.foodProductName}
                                    thumbnailUrl={
                                      foodProductImageUrls[item.foodProductId]
                                    }
                                  />
                                </span>
                                <div className={styles.productInfo}>
                                  <h4 className={styles.productName}>
                                    {item.foodProductName}
                                  </h4>
                                  <dl className={styles.amounts}>
                                    <div>
                                      <dt>与えた量</dt>
                                      <dd>{amounts.given}</dd>
                                    </div>
                                    <div>
                                      <dt>残した量</dt>
                                      <dd>{amounts.leftover}</dd>
                                    </div>
                                  </dl>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                        {record.mode === "strict" ? (
                          <dl
                            className={styles.summary}
                            aria-label="食事の合計（推定）"
                          >
                            {listIntakeTotals(totals).map(({ unit, total }) => (
                              <div key={unit}>
                                <dt>
                                  <ScaledIcon
                                    icon={FEEDING_INTAKE_ICON[unit]}
                                    aria-hidden="true"
                                    size={18}
                                  />
                                  {FEEDING_INTAKE_LABEL[unit]}
                                  <span className={styles.estimate}>
                                    （推定）
                                  </span>
                                </dt>
                                <dd>
                                  {total}
                                  <span>{unit}</span>
                                </dd>
                              </div>
                            ))}
                            <div>
                              <dt>
                                <ScaledIcon
                                  icon={CalorieIcon}
                                  aria-hidden="true"
                                  size={18}
                                />
                                カロリー
                                <span className={styles.estimate}>
                                  （推定）
                                </span>
                              </dt>
                              <dd>
                                {totals.totalKcal.toFixed(1)}
                                <span>kcal</span>
                              </dd>
                            </div>
                          </dl>
                        ) : null}
                        {record.memo ? (
                          <dl className={styles.details}>
                            <div>
                              <dt>備考</dt>
                              <dd>{record.memo}</dd>
                            </div>
                          </dl>
                        ) : null}
                      </RecordCard>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}

      <Pagination
        page={page}
        totalPages={totalPages}
        getHref={(target) =>
          buildPageHref(`/cats/${catId}/feeding-records`, target)
        }
      />
    </main>
  );
}
