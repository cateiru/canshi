"use client";

import { SymptomIcon } from "@canshi/shared/ui/RecordIcons";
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
import { hospitalVisitOptionLabel } from "@/features/hospital-visits/domain/labels";
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaGallery } from "@/features/media/presentation/MediaGallery";
import { notFound } from "@/features/navigation/router";
import { toRecordContributions } from "@/features/record-contributors/presentation/graphqlContributions";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { STATUS_LABEL } from "../domain/labels";
import styles from "./SymptomsPage.module.css";
import {
  DeleteSymptomDocument,
  SymptomsPageDocument,
} from "./symptoms.generated";

const STATUS_BADGE_COLOR = {
  ongoing: "warning",
  improving: "info",
  resolved: "success",
} as const;

type SymptomsPageProps = {
  catId: string;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** 症状記録の一覧 */
export function SymptomsPage({ catId, page }: SymptomsPageProps) {
  const query = useGraphqlQuery(SymptomsPageDocument, { catId, ...page });
  const deleteSymptom = useGraphqlDelete(DeleteSymptomDocument, query.reload);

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
  const { edges, pageInfo } = cat.symptoms;
  const records = edges.map(({ node }) => node);
  const isFirstPage = !page.after && !page.before;
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <PageTitle>{`${cat.name}の症状記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "症状記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={SymptomIcon}>
          {cat.name}の症状記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/symptoms/new`}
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
          icon={SymptomIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/symptoms/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだ症状記録がありません。
        </RecordEmptyState>
      ) : (
        <ul className={styles.list}>
          {records.map((record) => (
            <li key={record.id}>
              <RecordCard aria-label={record.symptomType}>
                <div className={styles.recordHeader}>
                  <div className={styles.titleGroup}>
                    <h2 className={styles.recordTitle}>{record.symptomType}</h2>
                    <Badge
                      color={STATUS_BADGE_COLOR[fromGraphqlEnum(record.status)]}
                    >
                      {STATUS_LABEL[fromGraphqlEnum(record.status)]}
                    </Badge>
                  </div>
                  <div className={styles.cardActions}>
                    <RecordContributors
                      contributors={toRecordContributions(record.contributions)}
                    />
                    {readOnly ? null : (
                      <>
                        <IconButtonLink
                          href={`/cats/${catId}/symptoms/${record.id}/edit`}
                          icon={TbPencil}
                          aria-label="編集する"
                          title="編集する"
                        />
                        <DeleteRecordButton
                          action={() => deleteSymptom({ catId, id: record.id })}
                          title="症状記録の削除"
                          description="この症状記録を削除しますか？この操作は取り消せません。"
                          iconOnly
                        />
                      </>
                    )}
                  </div>
                </div>

                <p className={styles.meta}>
                  <ScaledIcon icon={TbClock} aria-hidden="true" size={16} />
                  <time dateTime={`${record.onsetDate}T${record.onsetTime}`}>
                    {record.onsetDate} {record.onsetTime}
                  </time>
                </p>

                <dl className={styles.details}>
                  {record.frequencyOrSeverity ? (
                    <div>
                      <dt>回数・程度</dt>
                      <dd>{record.frequencyOrSeverity}</dd>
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
                  {record.hospitalVisitId ? (
                    <div>
                      <dt>関連する通院記録</dt>
                      <dd>
                        {record.hospitalVisit
                          ? hospitalVisitOptionLabel(record.hospitalVisit)
                          : "不明な通院記録"}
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

                <div className={styles.media}>
                  <MediaGallery
                    assets={toMediaAssetViews(record.media)}
                    title="症状の写真・動画"
                  />
                </div>
              </RecordCard>
            </li>
          ))}
        </ul>
      )}

      <GraphqlPagination
        basePath={`/cats/${catId}/symptoms`}
        page={page}
        count={records.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />
    </main>
  );
}
