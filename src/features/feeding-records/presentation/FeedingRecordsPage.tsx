"use client";

import { CalorieIcon, FeedingIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { notFound } from "next/navigation";
import { type ReactNode, useState } from "react";
import { TbCalendarEvent, TbClock, TbPencil, TbPlus } from "react-icons/tb";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  IconButtonLink,
  RecordCard,
  RecordEmptyState,
} from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { FoodProductImage } from "@/features/food-products/presentation/FoodProductImage";
import type { CursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { GraphqlPagination } from "@/features/graphql/presentation/client/GraphqlPagination";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlDelete } from "@/features/graphql/presentation/client/useGraphqlDelete";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { toRecordContributions } from "@/features/record-contributors/presentation/graphqlContributions";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import {
  combineDateTimeUtc,
  formatDateHeadingUtc,
  getNaiveUtcNow,
  getRelativeDayLabelUtc,
} from "@/features/shared/datetime";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { listIntakeTotals } from "../domain/calculations";
import {
  FEEDING_INTAKE_LABEL,
  FEEDING_MODE_LABEL,
  formatFeedingItemAmounts,
} from "../domain/labels";
import { CatFeedingChart } from "./CatFeedingChart";
import styles from "./FeedingRecordsPage.module.css";
import {
  DeleteFeedingRecordDocument,
  FeedingRecordsPageDocument,
  type FeedingRecordsPageQuery,
} from "./feedingRecords.generated";
import { groupRecordsByDate } from "./groupByDate";
import { FEEDING_INTAKE_ICON } from "./intakeIcons";

type FeedingRecordsPageProps = {
  catId: string;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** ごはん記録の一覧 */
export function FeedingRecordsPage({ catId, page }: FeedingRecordsPageProps) {
  const query = useGraphqlQuery(FeedingRecordsPageDocument, {
    catId,
    ...page,
  });
  const deleteFeedingRecord = useGraphqlDelete(
    DeleteFeedingRecordDocument,
    query.reload,
  );
  const [now] = useState(getNaiveUtcNow);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat } = query.data;
  if (!cat) {
    notFound();
  }
  const { edges, pageInfo } = cat.feedingRecords;
  const records = edges.map(({ node }) => node);
  const isFirstPage = !page.after && !page.before;
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);
  // ページの境目で同じ日の記録が前後のページに分かれることがある
  const dateGroups = groupRecordsByDate(records);
  // 推定値のない記録（基準量のないあいまいモード）はグラフに含めないため、そうした記録しかなければグラフを出さない。
  // ほかのページがあるときは、そこに推定値のある記録があるかがわからないため出しておく
  const hasChart =
    records.some(({ totals }) => totals != null) ||
    pageInfo.hasNextPage ||
    pageInfo.hasPreviousPage;

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <PageTitle>{`${cat.name}のごはん記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "ごはん記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={FeedingIcon}>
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

      {hasChart && <CatFeedingChart key={catId} catId={catId} />}

      {records.length === 0 && isFirstPage ? (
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
                    {getRelativeDayLabelUtc(group.dateKey, now) ??
                      formatDateHeadingUtc(
                        combineDateTimeUtc(group.dateKey, "00:00"),
                      )}
                  </time>
                </h2>
              </div>
              <ul className={styles.dateRecords}>
                {group.records.map((record) => (
                  <li key={record.id}>
                    <FeedingRecordCard
                      record={record}
                      actions={
                        readOnly ? null : (
                          <>
                            <IconButtonLink
                              href={`/cats/${catId}/feeding-records/${record.id}/edit`}
                              icon={TbPencil}
                              aria-label="編集する"
                              title="編集する"
                            />
                            <DeleteRecordButton
                              action={() =>
                                deleteFeedingRecord({ catId, id: record.id })
                              }
                              title="ごはん記録の削除"
                              description="このごはん記録を削除しますか？この操作は取り消せません。"
                              iconOnly
                            />
                          </>
                        )
                      }
                    />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      <GraphqlPagination
        basePath={`/cats/${catId}/feeding-records`}
        page={page}
        count={records.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />
    </main>
  );
}

type FeedingRecordNode = NonNullable<
  FeedingRecordsPageQuery["cat"]
>["feedingRecords"]["edges"][number]["node"];

type FeedingRecordCardProps = {
  record: FeedingRecordNode;
  /** 編集・削除のボタン。見返すだけのときは出さない */
  actions: ReactNode;
};

function FeedingRecordCard({ record, actions }: FeedingRecordCardProps) {
  const { occurredDate, occurredTime, totals } = record;
  const mode = fromGraphqlEnum(record.mode);

  return (
    <RecordCard aria-label={`${occurredDate} ${occurredTime}`}>
      <div className={styles.recordHeader}>
        <h3 className={styles.recordDate}>
          <ScaledIcon icon={TbClock} aria-hidden="true" size={18} />
          <time dateTime={`${occurredDate}T${occurredTime}`}>
            {occurredTime}
          </time>
          {mode === "approximate" ? (
            <Badge color="info">{FEEDING_MODE_LABEL[mode]}</Badge>
          ) : null}
        </h3>
        <div className={styles.cardActions}>
          <RecordContributors
            contributors={toRecordContributions(record.contributions)}
          />
          {actions}
        </div>
      </div>
      <ul className={styles.itemsList}>
        {record.items.map((item) => {
          const amounts = formatFeedingItemAmounts(mode, {
            amountUnit: fromGraphqlEnum(item.amountUnit),
            givenAmountG: item.givenAmountG,
            leftoverAmountG: item.leftoverAmountG,
            givenAmountLevel:
              item.givenAmountLevel && fromGraphqlEnum(item.givenAmountLevel),
            leftoverLevel:
              item.leftoverLevel && fromGraphqlEnum(item.leftoverLevel),
          });
          return (
            <li key={item.id} className={styles.product}>
              <span className={styles.productImage}>
                <FoodProductImage
                  name={item.foodProductName}
                  thumbnailUrl={item.foodProduct?.image?.thumbnailUrl}
                />
              </span>
              <div className={styles.productInfo}>
                <h4 className={styles.productName}>{item.foodProductName}</h4>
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
      {totals ? (
        <dl className={styles.summary} aria-label="食事の合計（推定）">
          {listIntakeTotals({
            totalIntakeG: totals.intakeG,
            totalIntakeMl: totals.intakeMl,
          }).map(({ unit, total }) => (
            <div key={unit}>
              <dt>
                <ScaledIcon
                  icon={FEEDING_INTAKE_ICON[unit]}
                  aria-hidden="true"
                  size={18}
                />
                {FEEDING_INTAKE_LABEL[unit]}
                <span className={styles.estimate}>（推定）</span>
              </dt>
              <dd>
                {total}
                <span>{unit}</span>
              </dd>
            </div>
          ))}
          <div>
            <dt>
              <ScaledIcon icon={CalorieIcon} aria-hidden="true" size={18} />
              カロリー
              <span className={styles.estimate}>（推定）</span>
            </dt>
            <dd>
              {totals.kcal.toFixed(1)}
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
  );
}
