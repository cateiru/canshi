"use client";

import { PoopIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbClock, TbPencil, TbPlus } from "react-icons/tb";
import {
  Badge,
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
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaGallery } from "@/features/media/presentation/MediaGallery";
import { notFound } from "@/features/navigation/router";
import { toRecordContributions } from "@/features/record-contributors/presentation/graphqlContributions";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { CONSISTENCY_LABEL } from "../domain/labels";
import { CatPoopRecordChart } from "./CatPoopRecordChart";
import styles from "./PoopRecordsPage.module.css";
import {
  DeletePoopRecordDocument,
  PoopRecordsPageDocument,
} from "./poopRecords.generated";

type PoopRecordsPageProps = {
  catId: string;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** うんち記録の一覧 */
export function PoopRecordsPage({ catId, page }: PoopRecordsPageProps) {
  const query = useGraphqlQuery(PoopRecordsPageDocument, { catId, ...page });
  const deletePoopRecord = useGraphqlDelete(
    DeletePoopRecordDocument,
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
  const { edges, pageInfo } = cat.poopRecords;
  const records = edges.map(({ node }) => node);
  const isFirstPage = !page.after && !page.before;
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <PageTitle>{`${cat.name}のうんち記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "うんち記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={PoopIcon}>
          {cat.name}のうんち記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/poop-records/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            記録する
          </ButtonLink>
        )}
      </div>

      {records.length > 0 && <CatPoopRecordChart key={catId} catId={catId} />}

      {records.length === 0 && isFirstPage ? (
        <RecordEmptyState
          icon={PoopIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/poop-records/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだうんち記録がありません。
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
                          href={`/cats/${catId}/poop-records/${record.id}/edit`}
                          icon={TbPencil}
                          aria-label="編集する"
                          title="編集する"
                        />
                        <DeleteRecordButton
                          action={() =>
                            deletePoopRecord({ catId, id: record.id })
                          }
                          title="うんち記録の削除"
                          description="このうんち記録を削除しますか？この操作は取り消せません。"
                          iconOnly
                        />
                      </>
                    )}
                  </div>
                </div>

                <dl className={styles.details}>
                  <div>
                    <dt>状態</dt>
                    <dd>
                      {CONSISTENCY_LABEL[fromGraphqlEnum(record.consistency)]}
                    </dd>
                  </div>
                  {record.amount ? (
                    <div>
                      <dt>量</dt>
                      <dd>{record.amount}</dd>
                    </div>
                  ) : null}
                  {record.color ? (
                    <div>
                      <dt>色</dt>
                      <dd>{record.color}</dd>
                    </div>
                  ) : null}
                  {record.appetiteNote ? (
                    <div>
                      <dt>食欲</dt>
                      <dd>{record.appetiteNote}</dd>
                    </div>
                  ) : null}
                  {record.energyNote ? (
                    <div>
                      <dt>元気</dt>
                      <dd>{record.energyNote}</dd>
                    </div>
                  ) : null}
                  {record.memo ? (
                    <div>
                      <dt>備考</dt>
                      <dd>{record.memo}</dd>
                    </div>
                  ) : null}
                </dl>

                {record.hasBlood || record.hasForeignObject ? (
                  <div className={styles.badges}>
                    {record.hasBlood ? (
                      <Badge color="error">血液あり</Badge>
                    ) : null}
                    {record.hasForeignObject ? (
                      <Badge color="warning">異物あり</Badge>
                    ) : null}
                  </div>
                ) : null}

                <div className={styles.media}>
                  <MediaGallery
                    assets={toMediaAssetViews(record.media)}
                    title="うんちの写真"
                  />
                </div>
              </RecordCard>
            </li>
          ))}
        </ul>
      )}

      <GraphqlPagination
        basePath={`/cats/${catId}/poop-records`}
        page={page}
        count={records.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />
    </main>
  );
}
