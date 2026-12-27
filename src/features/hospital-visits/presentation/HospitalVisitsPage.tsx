"use client";

import { HospitalIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbClock, TbPencil, TbPlus } from "react-icons/tb";
import {
  Breadcrumb,
  ButtonLink,
  IconButtonLink,
  RecordCard,
  RecordEmptyState,
} from "@/components/ui";
import { NEUTER_TERM } from "@/features/cats/domain/labels";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { formatYen } from "@/features/expenses/domain/labels";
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
import { CatHospitalVisitChart } from "./CatHospitalVisitChart";
import styles from "./HospitalVisitsPage.module.css";
import {
  DeleteHospitalVisitDocument,
  HospitalVisitsPageDocument,
} from "./hospitalVisits.generated";
import { NeuterStatusConfirmModal } from "./NeuterStatusConfirmModal";

type HospitalVisitsPageProps = {
  catId: string;
  /** URL で指定した位置 */
  page: CursorPage;
  /** 避妊・去勢の通院記録を追加した直後に、プロフィールを「済」にするかを聞く */
  confirmNeuter: boolean;
};

/** 通院記録の一覧 */
export function HospitalVisitsPage({
  catId,
  page,
  confirmNeuter,
}: HospitalVisitsPageProps) {
  const query = useGraphqlQuery(HospitalVisitsPageDocument, { catId, ...page });
  const deleteHospitalVisit = useGraphqlDelete(
    DeleteHospitalVisitDocument,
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
  const { edges, pageInfo } = cat.hospitalVisits;
  const records = edges.map(({ node }) => node);
  const isFirstPage = !page.after && !page.before;
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <PageTitle>{`${cat.name}の通院記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "通院記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={HospitalIcon}>
          {cat.name}の通院記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/hospital-visits/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            記録する
          </ButtonLink>
        )}
      </div>

      {records.length > 0 && (
        <CatHospitalVisitChart key={catId} catId={catId} />
      )}

      {records.length === 0 && isFirstPage ? (
        <RecordEmptyState
          icon={HospitalIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/hospital-visits/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだ通院記録がありません。
        </RecordEmptyState>
      ) : (
        <ul className={styles.list}>
          {records.map((record) => {
            const { medications, expense } = record;
            return (
              <li key={record.id}>
                <RecordCard aria-label={record.reason}>
                  <div className={styles.recordHeader}>
                    <h2 className={styles.recordTitle}>{record.reason}</h2>
                    <div className={styles.cardActions}>
                      <RecordContributors
                        contributors={toRecordContributions(
                          record.contributions,
                        )}
                      />
                      {readOnly ? null : (
                        <>
                          <IconButtonLink
                            href={`/cats/${catId}/hospital-visits/${record.id}/edit`}
                            icon={TbPencil}
                            aria-label="編集する"
                            title="編集する"
                          />
                          <DeleteRecordButton
                            action={() =>
                              deleteHospitalVisit({ catId, id: record.id })
                            }
                            title="通院記録の削除"
                            description="この通院記録を削除しますか？この操作は取り消せません。"
                            iconOnly
                          />
                        </>
                      )}
                    </div>
                  </div>

                  <p className={styles.meta}>
                    <ScaledIcon icon={TbClock} aria-hidden="true" size={16} />
                    <time
                      dateTime={`${record.visitedDate}T${record.visitedTime}`}
                    >
                      {record.visitedDate} {record.visitedTime}
                    </time>
                  </p>

                  <dl className={styles.details}>
                    {record.symptomId ? (
                      <div>
                        <dt>関連する症状</dt>
                        <dd>{record.symptom?.symptomType ?? "不明な症状"}</dd>
                      </div>
                    ) : null}
                    {record.diagnosis ? (
                      <div>
                        <dt>診断・所見</dt>
                        <dd>{record.diagnosis}</dd>
                      </div>
                    ) : null}
                    {record.examinationResults ? (
                      <div>
                        <dt>検査と結果</dt>
                        <dd>{record.examinationResults}</dd>
                      </div>
                    ) : null}
                    {record.treatment ? (
                      <div>
                        <dt>注射・処置</dt>
                        <dd>{record.treatment}</dd>
                      </div>
                    ) : null}
                    {medications.length > 0 ? (
                      <div>
                        <dt>処方薬</dt>
                        <dd>
                          {medications
                            .map((medication) => medication.name)
                            .join("、")}
                        </dd>
                      </div>
                    ) : null}
                    {expense ? (
                      <div>
                        <dt>病院代</dt>
                        <dd>{formatYen(expense.amountYen)}</dd>
                      </div>
                    ) : null}
                    {record.nextVisitDate ? (
                      <div>
                        <dt>次回受診予定</dt>
                        <dd>
                          {record.nextVisitDate} {record.nextVisitTime}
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
                      title="診療明細などの写真"
                      fit="actual"
                    />
                  </div>
                </RecordCard>
              </li>
            );
          })}
        </ul>
      )}

      <GraphqlPagination
        basePath={`/cats/${catId}/hospital-visits`}
        page={page}
        count={records.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />

      {confirmNeuter && cat.neuterStatus !== "NEUTERED" ? (
        <NeuterStatusConfirmModal
          catId={catId}
          catName={cat.name}
          term={NEUTER_TERM[fromGraphqlEnum(cat.sex)]}
        />
      ) : null}
    </main>
  );
}
