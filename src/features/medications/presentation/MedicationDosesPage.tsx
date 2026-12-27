"use client";

import { MedicationIcon } from "@canshi/shared/ui/RecordIcons";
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
import { notFound } from "@/features/navigation/router";
import { toRecordContributions } from "@/features/record-contributors/presentation/graphqlContributions";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import styles from "./MedicationDosesPage.module.css";
import {
  DeleteMedicationDoseDocument,
  MedicationDosesPageDocument,
} from "./medicationDoses.generated";
import { medicationDosesPath } from "./saveMedicationDose";

type MedicationDosesPageProps = {
  catId: string;
  medicationId: string;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** 投薬実績の一覧 */
export function MedicationDosesPage({
  catId,
  medicationId,
  page,
}: MedicationDosesPageProps) {
  const query = useGraphqlQuery(MedicationDosesPageDocument, {
    catId,
    medicationId,
    ...page,
  });
  const deleteMedicationDose = useGraphqlDelete(
    DeleteMedicationDoseDocument,
    query.reload,
  );

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, medication } = query.data;
  if (!cat || !medication) {
    notFound();
  }
  const { edges, pageInfo } = medication.doses;
  const doses = edges.map(({ node }) => node);
  const isFirstPage = !page.after && !page.before;
  const basePath = medicationDosesPath(catId, medicationId);
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <PageTitle>{`${medication.name}の投薬実績`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "服薬予定", href: `/cats/${catId}/medications` },
          { label: "投薬実績" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={MedicationIcon}>
          {medication.name}の投薬実績
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`${basePath}/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            記録する
          </ButtonLink>
        )}
      </div>

      {doses.length === 0 && isFirstPage ? (
        <RecordEmptyState
          icon={MedicationIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`${basePath}/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の実績を記録する
              </ButtonLink>
            )
          }
        >
          まだ投薬実績がありません。
        </RecordEmptyState>
      ) : (
        <ul className={styles.list}>
          {doses.map((dose) => (
            <li key={dose.id}>
              <RecordCard
                aria-label={`${dose.occurredDate} ${dose.occurredTime}`}
              >
                <div className={styles.recordHeader}>
                  <h2 className={styles.recordDate}>
                    <ScaledIcon icon={TbClock} aria-hidden="true" size={18} />
                    <time
                      dateTime={`${dose.occurredDate}T${dose.occurredTime}`}
                    >
                      {dose.occurredDate} {dose.occurredTime}
                    </time>
                  </h2>
                  <div className={styles.cardActions}>
                    <RecordContributors
                      contributors={toRecordContributions(dose.contributions)}
                    />
                    {readOnly ? null : (
                      <>
                        <IconButtonLink
                          href={`${basePath}/${dose.id}/edit`}
                          icon={TbPencil}
                          aria-label="編集する"
                          title="編集する"
                        />
                        <DeleteRecordButton
                          action={() =>
                            deleteMedicationDose({ catId, id: dose.id })
                          }
                          title="投薬実績の削除"
                          description="この投薬実績を削除しますか？この操作は取り消せません。"
                          iconOnly
                        />
                      </>
                    )}
                  </div>
                </div>

                <div className={styles.badges}>
                  <Badge color={dose.wasAdministered ? "success" : "warning"}>
                    {dose.wasAdministered ? "投薬できた" : "投薬できなかった"}
                  </Badge>
                </div>

                {dose.memo ? <p className={styles.memo}>{dose.memo}</p> : null}
              </RecordCard>
            </li>
          ))}
        </ul>
      )}

      <GraphqlPagination
        basePath={basePath}
        page={page}
        count={doses.length}
        pageInfo={pageInfo}
        isPrevious={query.isPrevious}
      />
    </main>
  );
}
