"use client";

import { MedicationIcon } from "@canshi/shared/ui/RecordIcons";
import { TbActivity, TbPencil, TbPlus } from "react-icons/tb";
import {
  Breadcrumb,
  ButtonLink,
  Collapsible,
  IconButtonLink,
  RecordCard,
  RecordEmptyState,
} from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlDelete } from "@/features/graphql/presentation/client/useGraphqlDelete";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { hospitalVisitOptionLabel } from "@/features/hospital-visits/domain/labels";
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import { MediaGallery } from "@/features/media/presentation/MediaGallery";
import { notFound } from "@/features/navigation/router";
import { toRecordContributions } from "@/features/record-contributors/presentation/graphqlContributions";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { MedicationHistoryButton } from "./MedicationHistoryButton";
import styles from "./MedicationsPage.module.css";
import {
  ArchiveMedicationDocument,
  DeleteMedicationDocument,
  type MedicationCardFragment,
  MedicationsPageDocument,
  RestoreMedicationDocument,
} from "./medications.generated";

/** 服薬予定（服用中のものと服薬歴）の一覧 */
export function MedicationsPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(MedicationsPageDocument, { catId });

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
  const { current, history } = cat;
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);
  const cardProps = { catId, reload: query.reload, readOnly };

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の服薬予定`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "服薬予定" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={MedicationIcon}>
          {cat.name}の服薬予定
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/medications/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            服薬予定を登録する
          </ButtonLink>
        )}
      </div>

      {current.length === 0 && history.length === 0 ? (
        <RecordEmptyState
          icon={MedicationIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/medications/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の服薬予定を登録する
              </ButtonLink>
            )
          }
        >
          まだ服薬予定が登録されていません。
        </RecordEmptyState>
      ) : (
        <>
          {current.length === 0 ? (
            <RecordEmptyState icon={MedicationIcon}>
              服用中の薬はありません。
            </RecordEmptyState>
          ) : (
            <ul className={styles.list}>
              {current.map((medication) => (
                <li key={medication.id}>
                  <MedicationCard medication={medication} {...cardProps} />
                </li>
              ))}
            </ul>
          )}

          {history.length > 0 ? (
            <Collapsible
              title="服薬歴"
              titleAside={`${history.length}件`}
              defaultExpanded={false}
              storageKey="canshi:medication-history-expanded"
            >
              <ul className={styles.list}>
                {history.map((medication) => (
                  <li key={medication.id}>
                    <MedicationCard
                      medication={medication}
                      {...cardProps}
                      headingLevel={3}
                      className={styles.historyCard}
                    />
                  </li>
                ))}
              </ul>
            </Collapsible>
          ) : null}
        </>
      )}
    </main>
  );
}

type MedicationCardProps = {
  medication: MedicationCardFragment;
  catId: string;
  /** 一覧を読み直す */
  reload: () => Promise<void>;
  /** true なら編集・削除・服薬歴への移動の導線を出さない（メモリーへ移した猫のページ） */
  readOnly: boolean;
  /** 服薬歴（Collapsible の見出しの下）に置くときは 3 にする */
  headingLevel?: 2 | 3;
  className?: string;
};

function MedicationCard({
  medication,
  catId,
  reload,
  readOnly,
  headingLevel = 2,
  className,
}: MedicationCardProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const variables = { catId, id: medication.id };
  const deleteMedication = useGraphqlDelete(DeleteMedicationDocument, reload);
  const archiveMedication = useGraphqlAction(ArchiveMedicationDocument, reload);
  const restoreMedication = useGraphqlAction(RestoreMedicationDocument, reload);

  return (
    <RecordCard aria-label={medication.name} className={className}>
      <div className={styles.recordHeader}>
        <Heading className={styles.recordTitle}>{medication.name}</Heading>
        <div className={styles.cardActions}>
          <RecordContributors
            contributors={toRecordContributions(medication.contributions)}
          />
          {readOnly ? null : (
            <>
              <IconButtonLink
                href={`/cats/${catId}/medications/${medication.id}/edit`}
                icon={TbPencil}
                aria-label="編集する"
                title="編集する"
              />
              <DeleteRecordButton
                action={() => deleteMedication(variables)}
                title="服薬予定の削除"
                description="この服薬予定を削除しますか？関連する投薬実績も参照できなくなります。"
                iconOnly
              />
            </>
          )}
        </div>
      </div>

      <dl className={styles.details}>
        <div>
          <dt>1回量</dt>
          <dd>{medication.doseAmount}</dd>
        </div>
        <div>
          <dt>1日の回数</dt>
          <dd>{medication.dosesPerDay}回</dd>
        </div>
        <div>
          <dt>服用期間</dt>
          <dd>
            {medication.startDate} 〜 {medication.endDate ?? "終了未定"}
          </dd>
        </div>
        {medication.archivedDate ? (
          <div>
            <dt>服薬歴に移した日</dt>
            <dd>{medication.archivedDate}</dd>
          </div>
        ) : null}
        {medication.symptomId ? (
          <div>
            <dt>関連する症状</dt>
            <dd>{medication.symptom?.symptomType ?? "不明な症状"}</dd>
          </div>
        ) : null}
        {medication.hospitalVisitId ? (
          <div>
            <dt>処方元の通院記録</dt>
            <dd>
              {medication.hospitalVisit
                ? hospitalVisitOptionLabel(medication.hospitalVisit)
                : "不明な通院記録"}
            </dd>
          </div>
        ) : null}
      </dl>

      <div className={styles.media}>
        <MediaGallery
          assets={toMediaAssetViews(medication.media)}
          title="処方箋・薬袋の写真"
          fit="actual"
        />
      </div>

      {medication.isEnded ? (
        <p className={styles.historyNote}>
          終了予定日を過ぎたため服薬歴に表示しています。服薬予定に戻すには終了予定日を変更してください。
        </p>
      ) : null}

      <div className={styles.primaryAction}>
        <ButtonLink
          href={`/cats/${catId}/medications/${medication.id}/doses`}
          variant="primary"
          leftIcon={TbActivity}
        >
          投薬実績を見る
        </ButtonLink>
        {medication.isEnded || readOnly ? null : medication.archivedDate ? (
          <MedicationHistoryButton
            action={() => restoreMedication(variables)}
            kind="unarchive"
          />
        ) : (
          <MedicationHistoryButton
            action={() => archiveMedication(variables)}
            kind="archive"
          />
        )}
      </div>
    </RecordCard>
  );
}
