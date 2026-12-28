"use client";

import { WaterIcon } from "@canshi/shared/ui/RecordIcons";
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
  MEASUREMENT_METHOD_LABEL,
  SUBJECTIVE_AMOUNT_LABEL,
} from "../domain/labels";
import styles from "./WaterRecordsPage.module.css";
import {
  DeleteWaterRecordDocument,
  WaterRecordsPageDocument,
} from "./waterRecords.generated";

type WaterRecordsPageProps = {
  catId: string;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** 飲水の記録の一覧。GraphQL で作る画面の手本（`AGENTS.md` の「GraphQL で作る画面」参照） */
export function WaterRecordsPage({ catId, page }: WaterRecordsPageProps) {
  const query = useGraphqlQuery(WaterRecordsPageDocument, {
    catId,
    ...page,
  });
  const deleteWaterRecord = useGraphqlDelete(
    DeleteWaterRecordDocument,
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
  const { edges, pageInfo } = cat.waterRecords;
  const records = edges.map(({ node }) => node);
  const isFirstPage = !page.after && !page.before;
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);
  const deleteRecord = (id: string) => deleteWaterRecord({ catId, id });

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <PageTitle>{`${cat.name}の水の記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "水の記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={WaterIcon}>
          {cat.name}の水の記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/water-records/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            記録する
          </ButtonLink>
        )}
      </div>

      {records.length === 0 && isFirstPage ? (
        <RecordEmptyState
          icon={WaterIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/water-records/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだ水の記録がありません。
        </RecordEmptyState>
      ) : (
        <ul className={styles.list}>
          {records.map(({ occurredDate, occurredTime, ...record }) => (
            <li key={record.id}>
              <RecordCard aria-label={`${occurredDate} ${occurredTime}`}>
                <div className={styles.recordHeader}>
                  <h2 className={styles.recordDate}>
                    <ScaledIcon icon={TbClock} aria-hidden="true" size={18} />
                    <time dateTime={`${occurredDate}T${occurredTime}`}>
                      {occurredDate} {occurredTime}
                    </time>
                  </h2>
                  <div className={styles.cardActions}>
                    <RecordContributors
                      contributors={toRecordContributions(record.contributions)}
                    />
                    {readOnly ? null : (
                      <>
                        <IconButtonLink
                          href={`/cats/${catId}/water-records/${record.id}/edit`}
                          icon={TbPencil}
                          aria-label="編集する"
                          title="編集する"
                        />
                        <DeleteRecordButton
                          action={() => deleteRecord(record.id)}
                          title="水の記録の削除"
                          description="この水の記録を削除しますか？この操作は取り消せません。"
                          iconOnly
                        />
                      </>
                    )}
                  </div>
                </div>

                <dl className={styles.summary} aria-label="給水の合計">
                  <div>
                    <dt>
                      <ScaledIcon
                        icon={WaterIcon}
                        aria-hidden="true"
                        size={18}
                      />
                      給水量
                    </dt>
                    <dd>
                      {record.suppliedAmountMl}
                      <span>ml</span>
                    </dd>
                  </div>
                  <div>
                    <dt>
                      <ScaledIcon
                        icon={WaterIcon}
                        aria-hidden="true"
                        size={18}
                      />
                      推定飲水量
                      {record.hasSpill ? (
                        <span className={styles.estimate}>（参考値）</span>
                      ) : null}
                    </dt>
                    <dd>
                      {record.estimatedIntakeMl != null
                        ? record.estimatedIntakeMl
                        : "―"}
                      <span>ml</span>
                    </dd>
                  </div>
                </dl>

                <dl className={styles.details}>
                  <div>
                    <dt>残量</dt>
                    <dd>
                      {record.remainingAmountMl != null
                        ? `${record.remainingAmountMl} ml`
                        : "未入力"}
                    </dd>
                  </div>
                  <div>
                    <dt>測定方法</dt>
                    <dd>
                      {
                        MEASUREMENT_METHOD_LABEL[
                          fromGraphqlEnum(record.measurementMethod)
                        ]
                      }
                    </dd>
                  </div>
                  <div>
                    <dt>水交換</dt>
                    <dd>{record.wasWaterChanged ? "あり" : "なし"}</dd>
                  </div>
                  {record.subjectiveAmount ? (
                    <div>
                      <dt>主観評価</dt>
                      <dd>
                        {
                          SUBJECTIVE_AMOUNT_LABEL[
                            fromGraphqlEnum(record.subjectiveAmount)
                          ]
                        }
                      </dd>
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
        basePath={`/cats/${catId}/water-records`}
        page={page}
        count={records.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />
    </main>
  );
}
