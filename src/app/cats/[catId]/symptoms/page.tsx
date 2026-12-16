import { SymptomIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { notFound } from "next/navigation";
import { TbClock, TbPencil, TbPlus } from "react-icons/tb";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  IconButtonLink,
  Pagination,
  RecordCard,
  RecordEmptyState,
} from "@/components/ui";
import { getAccessibleCat } from "@/features/auth/presentation/session";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { catPageMetadata } from "@/features/cats/presentation/catPageMetadata";
import { hospitalVisitOptionLabel } from "@/features/hospital-visits/domain/labels";
import { listHospitalVisits } from "@/features/hospital-visits/infrastructure/queries";
import { toMediaAssetView } from "@/features/media/domain/view";
import { listMediaAssetsByRecords } from "@/features/media/infrastructure/queries";
import { MediaGallery } from "@/features/media/presentation/MediaGallery";
import { loadRecordContributors } from "@/features/record-contributors/presentation/load";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { formatDateTimeUtc } from "@/features/shared/datetime";
import {
  buildPageHref,
  paginate,
  parsePageParam,
} from "@/features/shared/pagination";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { recordIconTransition } from "@/features/shared/recordIconTransition";
import { STATUS_LABEL } from "@/features/symptoms/domain/labels";
import { SYMPTOM_MEDIA_TYPE } from "@/features/symptoms/domain/media";
import { listSymptoms } from "@/features/symptoms/infrastructure/queries";
import { deleteSymptomAction } from "@/features/symptoms/presentation/actions";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const generateMetadata = catPageMetadata(
  (catName) => `${catName}の症状記録`,
);

const STATUS_BADGE_COLOR = {
  ongoing: "warning",
  improving: "info",
  resolved: "success",
} as const;

type SymptomsPageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function SymptomsPage({
  params,
  searchParams,
}: SymptomsPageProps) {
  const { catId } = await params;
  const cat = await getAccessibleCat(catId);

  if (!cat) {
    notFound();
  }
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  const [records, hospitalVisitList] = await Promise.all([
    listSymptoms(catId),
    listHospitalVisits(catId),
  ]);
  const { page: pageParam } = await searchParams;
  const {
    items: pagedRecords,
    page,
    totalPages,
  } = paginate(records, parsePageParam(pageParam));
  const contributorsByRecordId = await loadRecordContributors(
    "symptom",
    pagedRecords.map((record) => record.id),
  );
  const mediaByRecordId = await listMediaAssetsByRecords(
    SYMPTOM_MEDIA_TYPE,
    pagedRecords.map((record) => record.id),
  );
  const hospitalVisitLabelById = new Map(
    hospitalVisitList.map((visit) => [
      visit.id,
      hospitalVisitOptionLabel(visit),
    ]),
  );

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "症状記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading
          icon={SymptomIcon}
          iconTransition={recordIconTransition("symptoms")}
        >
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

      {records.length === 0 ? (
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
          {pagedRecords.map((record) => (
            <li key={record.id}>
              <RecordCard aria-label={record.symptomType}>
                <div className={styles.recordHeader}>
                  <div className={styles.titleGroup}>
                    <h2 className={styles.recordTitle}>{record.symptomType}</h2>
                    <Badge color={STATUS_BADGE_COLOR[record.status]}>
                      {STATUS_LABEL[record.status]}
                    </Badge>
                  </div>
                  <div className={styles.cardActions}>
                    <RecordContributors
                      contributors={contributorsByRecordId.get(record.id)}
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
                          action={deleteSymptomAction.bind(
                            null,
                            catId,
                            record.id,
                          )}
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
                  <time dateTime={record.onsetAt.toISOString()}>
                    {formatDateTimeUtc(record.onsetAt)}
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
                        {hospitalVisitLabelById.get(record.hospitalVisitId) ??
                          "不明な通院記録"}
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
                    assets={(mediaByRecordId.get(record.id) ?? []).map(
                      toMediaAssetView,
                    )}
                    title="症状の写真・動画"
                  />
                </div>
              </RecordCard>
            </li>
          ))}
        </ul>
      )}

      <Pagination
        page={page}
        totalPages={totalPages}
        getHref={(target) => buildPageHref(`/cats/${catId}/symptoms`, target)}
      />
    </main>
  );
}
