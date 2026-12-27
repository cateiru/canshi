"use client";

import { MemoIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { useEffect } from "react";
import { TbClock, TbClockOff, TbPencil, TbPlus } from "react-icons/tb";
import {
  Breadcrumb,
  ButtonLink,
  FilterTabs,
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
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaGallery } from "@/features/media/presentation/MediaGallery";
import { notFound, useRouter } from "@/features/navigation/router";
import { toRecordContributions } from "@/features/record-contributors/presentation/graphqlContributions";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { MemoLabelList } from "./MemoLabelChip";
import styles from "./MemoRecordsPage.module.css";
import {
  DeleteMemoRecordDocument,
  MemoRecordsPageDocument,
} from "./memoRecords.generated";
import { memoLabelsPath, memoRecordsHref } from "./paths";

/** 絞り込まないときの、絞り込みの選択肢のキー */
const ALL_LABELS_KEY = "all";

type MemoRecordsPageProps = {
  catId: string;
  /** URL で指定した、絞り込むラベル */
  labelId: string | undefined;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** メモの一覧 */
export function MemoRecordsPage({
  catId,
  labelId,
  page,
}: MemoRecordsPageProps) {
  const query = useGraphqlQuery(MemoRecordsPageDocument, {
    catId,
    labelId,
    ...page,
  });
  const deleteMemoRecord = useGraphqlDelete(
    DeleteMemoRecordDocument,
    query.reload,
  );
  const cat = query.status === "success" ? query.data.cat : null;
  // 削除されたラベルや別の家のラベルが指定されたときは、絞り込まない一覧へ移す
  const isUnknownLabel =
    cat != null &&
    labelId != null &&
    !cat.household.memoLabels.some(({ id }) => id === labelId);
  const router = useRouter();
  useEffect(() => {
    if (isUnknownLabel) {
      router.replace(memoRecordsHref(catId));
    }
  }, [isUnknownLabel, router, catId]);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  if (!cat) {
    notFound();
  }
  const { edges, pageInfo } = cat.memoRecords;
  const records = edges.map(({ node }) => node);
  const isFirstPage = !page.after && !page.before;
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);
  // 絞り込みの選択肢は、このねこのメモに付いているラベルだけにする。絞り込み中のラベルは、
  // 付いたメモがなくなっても選択肢に残す
  const usedLabelIds = new Set(cat.usedMemoLabels.map(({ id }) => id));
  const filterLabels = cat.household.memoLabels.filter(
    ({ id }) => usedLabelIds.has(id) || id === labelId,
  );
  // 絞り込みを変えて読んでいるあいだは、前に読んだメモを表示している
  const shownLabel = cat.household.memoLabels.find(
    ({ id }) => id === query.variables.labelId,
  );

  return (
    <main
      className={styles.main}
      aria-busy={query.isPrevious || isUnknownLabel || undefined}
    >
      <PageTitle>{`${cat.name}のメモ`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "メモ" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={MemoIcon}>{cat.name}のメモ</RecordPageHeading>
        {readOnly ? null : (
          <div className={styles.headerActions}>
            <ButtonLink
              href={memoLabelsPath(cat.household.id)}
              variant="secondary"
            >
              ラベルの管理
            </ButtonLink>
            <ButtonLink
              href={`/cats/${catId}/memo-records/new`}
              variant="primary"
              className={styles.createButton}
              leftIcon={TbPlus}
            >
              記録する
            </ButtonLink>
          </div>
        )}
      </div>

      {filterLabels.length > 0 ? (
        <FilterTabs
          aria-label="ラベルでの絞り込み"
          selectedKey={labelId ?? ALL_LABELS_KEY}
          items={[
            {
              key: ALL_LABELS_KEY,
              href: memoRecordsHref(catId),
              label: "すべて",
            },
            ...filterLabels.map((label) => ({
              key: label.id,
              href: memoRecordsHref(catId, { labelId: label.id }),
              label: label.name,
            })),
          ]}
        />
      ) : null}

      {records.length > 0 || !isFirstPage ? (
        <ul className={styles.list}>
          {records.map((record) => {
            const recordedAt = record.recordedDate
              ? `${record.recordedDate} ${record.recordedTime}`
              : null;
            return (
              <li key={record.id}>
                <RecordCard aria-label={recordedAt ?? "日付なし"}>
                  <div className={styles.recordHeader}>
                    <h2 className={styles.recordDate}>
                      {recordedAt ? (
                        <>
                          <ScaledIcon
                            icon={TbClock}
                            aria-hidden="true"
                            size={18}
                          />
                          <time
                            dateTime={`${record.recordedDate}T${record.recordedTime}`}
                          >
                            {recordedAt}
                          </time>
                        </>
                      ) : (
                        <span className={styles.undated}>
                          <ScaledIcon
                            icon={TbClockOff}
                            aria-hidden="true"
                            size={18}
                          />
                          日付なし
                        </span>
                      )}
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
                            href={`/cats/${catId}/memo-records/${record.id}/edit`}
                            icon={TbPencil}
                            aria-label="編集する"
                            title="編集する"
                          />
                          <DeleteRecordButton
                            action={() =>
                              deleteMemoRecord({ catId, id: record.id })
                            }
                            title="メモの削除"
                            description="このメモを削除しますか？この操作は取り消せません。"
                            iconOnly
                          />
                        </>
                      )}
                    </div>
                  </div>

                  <MemoLabelList
                    labels={record.labels}
                    getHref={(labelId) => memoRecordsHref(catId, { labelId })}
                    className={styles.labels}
                  />

                  <p className={styles.content}>{record.content}</p>

                  <div className={styles.media}>
                    <MediaGallery
                      assets={toMediaAssetViews(record.media)}
                      title="メモの画像"
                    />
                  </div>
                </RecordCard>
              </li>
            );
          })}
        </ul>
      ) : shownLabel ? (
        <RecordEmptyState icon={MemoIcon}>
          「{shownLabel.name}」のラベルが付いたメモはありません。
        </RecordEmptyState>
      ) : isUnknownLabel ? null : (
        <RecordEmptyState
          icon={MemoIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/memo-records/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだメモがありません。
        </RecordEmptyState>
      )}

      <GraphqlPagination
        basePath={memoRecordsHref(catId, { labelId })}
        page={page}
        count={records.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />
    </main>
  );
}
