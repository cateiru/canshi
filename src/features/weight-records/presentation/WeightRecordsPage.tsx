"use client";

import { WeightIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbClock, TbPencil, TbPlus } from "react-icons/tb";
import {
  Breadcrumb,
  ButtonLink,
  IconButtonLink,
  RecordCard,
  RecordEmptyState,
} from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import type { CursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { GraphqlPagination } from "@/features/graphql/presentation/client/GraphqlPagination";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlDelete } from "@/features/graphql/presentation/client/useGraphqlDelete";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { notFound } from "@/features/navigation/router";
import { toRecordContributions } from "@/features/record-contributors/presentation/graphqlContributions";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import {
  formatBcs,
  INPUT_METHOD_LABEL,
  isBodyConditionScore,
} from "../domain/labels";
import { CatWeightChart } from "./CatWeightChart";
import styles from "./WeightRecordsPage.module.css";
import {
  DeleteWeightRecordDocument,
  WeightRecordsPageDocument,
} from "./weightRecords.generated";

type WeightRecordsPageProps = {
  catId: string;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** 体重記録の一覧 */
export function WeightRecordsPage({ catId, page }: WeightRecordsPageProps) {
  const query = useGraphqlQuery(WeightRecordsPageDocument, { catId, ...page });
  const deleteWeightRecord = useGraphqlDelete(
    DeleteWeightRecordDocument,
    query.reload,
  );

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
  const { edges, pageInfo } = cat.weightRecords;
  const records = edges.map(({ node }) => node);
  const isFirstPage = !page.after && !page.before;
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <PageTitle>{`${cat.name}の体重記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "体重記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={WeightIcon}>
          {cat.name}の体重記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/weight-records/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            記録する
          </ButtonLink>
        )}
      </div>

      {records.length > 0 && <CatWeightChart key={catId} catId={catId} />}

      {records.length === 0 && isFirstPage ? (
        <RecordEmptyState
          icon={WeightIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/weight-records/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだ体重記録がありません。
        </RecordEmptyState>
      ) : (
        <ul className={styles.list}>
          {records.map((record) => (
            <li key={record.id}>
              <RecordCard
                aria-label={`${record.occurredDate} ${record.occurredTime}`}
              >
                <div className={styles.recordHeader}>
                  <h2 className={styles.recordDate}>
                    <ScaledIcon icon={TbClock} aria-hidden="true" size={18} />
                    <time
                      dateTime={`${record.occurredDate}T${record.occurredTime}`}
                    >
                      {record.occurredDate} {record.occurredTime}
                    </time>
                  </h2>
                  <div className={styles.cardActions}>
                    <RecordContributors
                      contributors={toRecordContributions(record.contributions)}
                    />
                    {readOnly ? null : (
                      <>
                        <IconButtonLink
                          href={`/cats/${catId}/weight-records/${record.id}/edit`}
                          icon={TbPencil}
                          aria-label="編集する"
                          title="編集する"
                        />
                        <DeleteRecordButton
                          action={() =>
                            deleteWeightRecord({ catId, id: record.id })
                          }
                          title="体重記録の削除"
                          description="この体重記録を削除しますか？この操作は取り消せません。"
                          iconOnly
                        />
                      </>
                    )}
                  </div>
                </div>

                <dl className={styles.summary}>
                  <dt>
                    <ScaledIcon
                      icon={WeightIcon}
                      aria-hidden="true"
                      size={18}
                    />
                    体重
                  </dt>
                  <dd>
                    {record.catWeightKg.toFixed(2)}
                    <span>kg</span>
                  </dd>
                </dl>

                <dl className={styles.details}>
                  <div>
                    <dt>入力方法</dt>
                    <dd>
                      {INPUT_METHOD_LABEL[fromGraphqlEnum(record.inputMethod)]}
                    </dd>
                  </div>
                  {isBodyConditionScore(record.bcs) ? (
                    <div>
                      <dt>体型</dt>
                      <dd>{formatBcs(record.bcs)}</dd>
                    </div>
                  ) : null}
                  {record.memo ? (
                    <div>
                      <dt>備考</dt>
                      <dd>{record.memo}</dd>
                    </div>
                  ) : null}
                </dl>
              </RecordCard>
            </li>
          ))}
        </ul>
      )}

      <GraphqlPagination
        basePath={`/cats/${catId}/weight-records`}
        page={page}
        count={records.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />
    </main>
  );
}
