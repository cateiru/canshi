"use client";

import { ShampooIcon } from "@canshi/shared/ui/RecordIcons";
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
import { combineDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { calculateElapsedDays } from "../domain/calculations";
import styles from "./ShampooRecordsPage.module.css";
import {
  DeleteShampooRecordDocument,
  ShampooRecordsPageDocument,
} from "./shampooRecords.generated";

type ShampooRecordsPageProps = {
  catId: string;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** シャンプー記録の一覧 */
export function ShampooRecordsPage({ catId, page }: ShampooRecordsPageProps) {
  const isFirstPage = !page.after && !page.before;
  const query = useGraphqlQuery(ShampooRecordsPageDocument, {
    catId,
    ...page,
    readsLatest: !isFirstPage,
  });
  const deleteShampooRecord = useGraphqlDelete(
    DeleteShampooRecordDocument,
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
  const { edges, pageInfo } = cat.shampooRecords;
  const records = edges.map(({ node }) => node);
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);
  const latest = (cat.latest?.edges ?? edges)[0]?.node;
  const elapsedDays = latest
    ? calculateElapsedDays(
        combineDateTimeUtc(latest.performedDate, latest.performedTime),
        getNaiveUtcNow(),
      )
    : null;

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <PageTitle>{`${cat.name}のシャンプー記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "シャンプー記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={ShampooIcon}>
          {cat.name}のシャンプー記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/shampoo-records/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            記録する
          </ButtonLink>
        )}
      </div>

      {elapsedDays != null ? (
        <p className={styles.elapsed}>
          <ScaledIcon icon={ShampooIcon} aria-hidden="true" size={20} />
          <span>
            前回のシャンプーから<strong>{elapsedDays}</strong>日経過
          </span>
        </p>
      ) : null}

      {records.length === 0 && isFirstPage ? (
        <RecordEmptyState
          icon={ShampooIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/shampoo-records/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだシャンプー記録がありません。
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
                          href={`/cats/${catId}/shampoo-records/${record.id}/edit`}
                          icon={TbPencil}
                          aria-label="編集する"
                          title="編集する"
                        />
                        <DeleteRecordButton
                          action={() =>
                            deleteShampooRecord({ catId, id: record.id })
                          }
                          title="シャンプー記録の削除"
                          description="このシャンプー記録を削除しますか？この操作は取り消せません。"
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
        basePath={`/cats/${catId}/shampoo-records`}
        page={page}
        count={records.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />
    </main>
  );
}
