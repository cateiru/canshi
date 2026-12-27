"use client";

import { BrushingIcon } from "@canshi/shared/ui/RecordIcons";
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
import { calculateElapsedDays } from "@/features/shampoo-records/domain/calculations";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { combineDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { SHED_AMOUNT_LABEL } from "../domain/labels";
import styles from "./BrushingRecordsPage.module.css";
import {
  BrushingRecordsPageDocument,
  type BrushingRecordsPageQuery,
  DeleteBrushingRecordDocument,
} from "./brushingRecords.generated";

type BrushingRecordsPageProps = {
  catId: string;
  /** URL で指定した位置 */
  page: CursorPage;
};

type BrushingRecordNode = NonNullable<
  BrushingRecordsPageQuery["cat"]
>["brushingRecords"]["edges"][number]["node"];

/** カードに表示する項目。入力されたもの（チェックは付けたもの）だけを並べる */
function buildDetails(record: BrushingRecordNode) {
  const details: { label: string; value: string }[] = [];
  if (record.durationMinutes != null) {
    details.push({ label: "時間", value: `${record.durationMinutes}分` });
  }
  if (record.shedAmount) {
    details.push({
      label: "抜け毛の量",
      value: SHED_AMOUNT_LABEL[fromGraphqlEnum(record.shedAmount)],
    });
  }
  if (record.hasMats) {
    details.push({ label: "毛玉・もつれ", value: "あり" });
  }
  if (record.hasSkinIssue) {
    details.push({ label: "皮膚の異常", value: "あり" });
  }
  if (record.memo) {
    details.push({ label: "備考", value: record.memo });
  }
  return details;
}

/** ブラッシング記録の一覧 */
export function BrushingRecordsPage({ catId, page }: BrushingRecordsPageProps) {
  const isFirstPage = !page.after && !page.before;
  const query = useGraphqlQuery(BrushingRecordsPageDocument, {
    catId,
    ...page,
    readsLatest: !isFirstPage,
  });
  const deleteBrushingRecord = useGraphqlDelete(
    DeleteBrushingRecordDocument,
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
  const { edges, pageInfo } = cat.brushingRecords;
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
      <PageTitle>{`${cat.name}のブラッシング記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "ブラッシング記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={BrushingIcon}>
          {cat.name}のブラッシング記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/brushing-records/new`}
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
          <ScaledIcon icon={BrushingIcon} aria-hidden="true" size={20} />
          <span>
            前回のブラッシングから<strong>{elapsedDays}</strong>日経過
          </span>
        </p>
      ) : null}

      {records.length === 0 && isFirstPage ? (
        <RecordEmptyState
          icon={BrushingIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/brushing-records/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだブラッシング記録がありません。
        </RecordEmptyState>
      ) : (
        <ul className={styles.list}>
          {records.map((record) => {
            const details = buildDetails(record);
            return (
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
                        contributors={toRecordContributions(
                          record.contributions,
                        )}
                      />
                      {readOnly ? null : (
                        <>
                          <IconButtonLink
                            href={`/cats/${catId}/brushing-records/${record.id}/edit`}
                            icon={TbPencil}
                            aria-label="編集する"
                            title="編集する"
                          />
                          <DeleteRecordButton
                            action={() =>
                              deleteBrushingRecord({ catId, id: record.id })
                            }
                            title="ブラッシング記録の削除"
                            description="このブラッシング記録を削除しますか？この操作は取り消せません。"
                            iconOnly
                          />
                        </>
                      )}
                    </div>
                  </div>

                  {details.length > 0 ? (
                    <dl className={styles.details}>
                      {details.map(({ label, value }) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </RecordCard>
              </li>
            );
          })}
        </ul>
      )}

      <GraphqlPagination
        basePath={`/cats/${catId}/brushing-records`}
        page={page}
        count={records.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />
    </main>
  );
}
