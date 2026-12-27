"use client";

import { BroomIcon } from "@canshi/shared/ui/RecordIcons";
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
import { notFound } from "@/features/navigation/router";
import { toRecordContributions } from "@/features/record-contributors/presentation/graphqlContributions";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { CatCleaningRecordChart } from "./CatCleaningRecordChart";
import styles from "./CleaningRecordsPage.module.css";
import {
  CleaningRecordsPageDocument,
  DeleteCleaningRecordDocument,
} from "./cleaningRecords.generated";
import { cleaningRecordsPath } from "./saveCleaningRecord";

type CleaningRecordsPageProps = {
  catId: string;
  targetId: string;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** 掃除対象の実施記録の一覧 */
export function CleaningRecordsPage({
  catId,
  targetId,
  page,
}: CleaningRecordsPageProps) {
  const query = useGraphqlQuery(CleaningRecordsPageDocument, {
    catId,
    targetId,
    ...page,
  });
  const deleteCleaningRecord = useGraphqlDelete(
    DeleteCleaningRecordDocument,
    query.reload,
  );

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, cleaningTarget } = query.data;
  if (!cat || !cleaningTarget) {
    notFound();
  }
  const { edges, pageInfo } = cleaningTarget.records;
  const records = edges.map(({ node }) => node);
  const isFirstPage = !page.after && !page.before;
  const hasRecords = records.length > 0 || !isFirstPage;
  const basePath = cleaningRecordsPath(catId, targetId);
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <PageTitle>{`${cleaningTarget.name}の実施記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "掃除記録", href: `/cats/${catId}/cleaning` },
          { label: cleaningTarget.name },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={BroomIcon}>
          {cleaningTarget.name}の実施記録
        </RecordPageHeading>
        {cleaningTarget.isActive && !readOnly ? (
          <ButtonLink
            href={`${basePath}/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            記録する
          </ButtonLink>
        ) : null}
      </div>

      {hasRecords ? (
        <CatCleaningRecordChart catId={catId} targetId={targetId} />
      ) : null}

      {!hasRecords ? (
        <RecordEmptyState
          icon={BroomIcon}
          actions={
            cleaningTarget.isActive && !readOnly ? (
              <ButtonLink
                href={`${basePath}/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            ) : null
          }
        >
          まだ実施記録がありません。
        </RecordEmptyState>
      ) : (
        <ul className={styles.list}>
          {records.map((record) => (
            <li key={record.id}>
              <RecordCard
                aria-label={`${record.performedDate} ${record.performedTime}`}
              >
                <div className={styles.recordHeader}>
                  <h2 className={styles.recordDate}>
                    <ScaledIcon icon={TbClock} aria-hidden="true" size={18} />
                    <time
                      dateTime={`${record.performedDate}T${record.performedTime}`}
                    >
                      {record.performedDate} {record.performedTime}
                    </time>
                  </h2>
                  <div className={styles.cardActions}>
                    <RecordContributors
                      contributors={toRecordContributions(record.contributions)}
                    />
                    {readOnly ? null : (
                      <>
                        <IconButtonLink
                          href={`${basePath}/${record.id}/edit`}
                          icon={TbPencil}
                          aria-label="編集する"
                          title="編集する"
                        />
                        <DeleteRecordButton
                          action={() =>
                            deleteCleaningRecord({ catId, id: record.id })
                          }
                          title="掃除記録の削除"
                          description="この掃除記録を削除しますか？この操作は取り消せません。"
                          iconOnly
                        />
                      </>
                    )}
                  </div>
                </div>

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
          ))}
        </ul>
      )}

      <GraphqlPagination
        basePath={basePath}
        page={page}
        count={records.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />
    </main>
  );
}
