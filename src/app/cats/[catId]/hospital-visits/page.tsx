import { HospitalIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { notFound } from "next/navigation";
import { TbClock, TbPencil, TbPlus } from "react-icons/tb";
import {
  Breadcrumb,
  ButtonLink,
  IconButtonLink,
  Pagination,
  RecordCard,
  RecordEmptyState,
} from "@/components/ui";
import { getAccessibleCat } from "@/features/auth/presentation/session";
import { NEUTER_TERM } from "@/features/cats/domain/labels";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { catPageMetadata } from "@/features/cats/presentation/catPageMetadata";
import { formatYen } from "@/features/expenses/domain/labels";
import { listExpensesByHospitalVisitIds } from "@/features/expenses/infrastructure/queries";
import { HOSPITAL_VISIT_MEDIA_TYPE } from "@/features/hospital-visits/domain/media";
import { listHospitalVisits } from "@/features/hospital-visits/infrastructure/queries";
import { deleteHospitalVisitAction } from "@/features/hospital-visits/presentation/actions";
import { toHospitalVisitCalendarData } from "@/features/hospital-visits/presentation/chart";
import { HospitalVisitChart } from "@/features/hospital-visits/presentation/HospitalVisitChart";
import { NeuterStatusConfirmModal } from "@/features/hospital-visits/presentation/NeuterStatusConfirmModal";
import { NEUTER_CONFIRM_PARAM } from "@/features/hospital-visits/presentation/neuterConfirm";
import { toMediaAssetView } from "@/features/media/domain/view";
import { listMediaAssetsByRecords } from "@/features/media/infrastructure/queries";
import { MediaGallery } from "@/features/media/presentation/MediaGallery";
import { listMedicationsByHospitalVisitIds } from "@/features/medications/infrastructure/queries";
import { loadRecordContributors } from "@/features/record-contributors/presentation/load";
import { RecordContributors } from "@/features/record-contributors/presentation/RecordContributors";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import {
  buildPageHref,
  paginate,
  parsePageParam,
} from "@/features/shared/pagination";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { recordIconTransition } from "@/features/shared/recordIconTransition";
import { listSymptoms } from "@/features/symptoms/infrastructure/queries";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const generateMetadata = catPageMetadata(
  (catName) => `${catName}の通院記録`,
);

type HospitalVisitsPageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{
    page?: string | string[];
    [NEUTER_CONFIRM_PARAM]?: string | string[];
  }>;
};

export default async function HospitalVisitsPage({
  params,
  searchParams,
}: HospitalVisitsPageProps) {
  const { catId } = await params;
  const cat = await getAccessibleCat(catId);

  if (!cat) {
    notFound();
  }
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  const [visits, symptomList] = await Promise.all([
    listHospitalVisits(catId),
    listSymptoms(catId),
  ]);
  const { page: pageParam, [NEUTER_CONFIRM_PARAM]: confirmNeuterParam } =
    await searchParams;
  // 避妊・去勢の通院記録を追加した直後。プロフィールがすでに「済」なら聞かない
  const confirmNeuter =
    confirmNeuterParam === "1" && cat.neuterStatus !== "neutered";
  const {
    items: pagedVisits,
    page,
    totalPages,
  } = paginate(visits, parsePageParam(pageParam));
  const contributorsByRecordId = await loadRecordContributors(
    "hospital_visit",
    pagedVisits.map((visit) => visit.id),
  );
  const symptomNameById = new Map(
    symptomList.map((symptom) => [symptom.id, symptom.symptomType]),
  );
  const [prescribedMedicationsByVisit, mediaByRecordId, expenseByVisitId] =
    await Promise.all([
      listMedicationsByHospitalVisitIds(
        catId,
        pagedVisits.map((visit) => visit.id),
      ),
      listMediaAssetsByRecords(
        HOSPITAL_VISIT_MEDIA_TYPE,
        pagedVisits.map((visit) => visit.id),
      ),
      listExpensesByHospitalVisitIds(pagedVisits.map((visit) => visit.id)),
    ]);

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "通院記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading
          icon={HospitalIcon}
          iconTransition={recordIconTransition("hospital-visits")}
        >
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

      {visits.length > 0 && (
        <HospitalVisitChart
          data={toHospitalVisitCalendarData(visits)}
          now={getNaiveUtcNow().toISOString()}
        />
      )}

      {visits.length === 0 ? (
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
          {pagedVisits.map((visit) => {
            const prescribedMedications =
              prescribedMedicationsByVisit.get(visit.id) ?? [];
            const expense = expenseByVisitId.get(visit.id);
            return (
              <li key={visit.id}>
                <RecordCard aria-label={visit.reason}>
                  <div className={styles.recordHeader}>
                    <h2 className={styles.recordTitle}>{visit.reason}</h2>
                    <div className={styles.cardActions}>
                      <RecordContributors
                        contributors={contributorsByRecordId.get(visit.id)}
                      />
                      {readOnly ? null : (
                        <>
                          <IconButtonLink
                            href={`/cats/${catId}/hospital-visits/${visit.id}/edit`}
                            icon={TbPencil}
                            aria-label="編集する"
                            title="編集する"
                          />
                          <DeleteRecordButton
                            action={deleteHospitalVisitAction.bind(
                              null,
                              catId,
                              visit.id,
                            )}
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
                    <time dateTime={visit.visitedAt.toISOString()}>
                      {formatDateTimeUtc(visit.visitedAt)}
                    </time>
                  </p>

                  <dl className={styles.details}>
                    {visit.symptomId ? (
                      <div>
                        <dt>関連する症状</dt>
                        <dd>
                          {symptomNameById.get(visit.symptomId) ?? "不明な症状"}
                        </dd>
                      </div>
                    ) : null}
                    {visit.diagnosis ? (
                      <div>
                        <dt>診断・所見</dt>
                        <dd>{visit.diagnosis}</dd>
                      </div>
                    ) : null}
                    {visit.examinationResults ? (
                      <div>
                        <dt>検査と結果</dt>
                        <dd>{visit.examinationResults}</dd>
                      </div>
                    ) : null}
                    {visit.treatment ? (
                      <div>
                        <dt>注射・処置</dt>
                        <dd>{visit.treatment}</dd>
                      </div>
                    ) : null}
                    {prescribedMedications.length > 0 ? (
                      <div>
                        <dt>処方薬</dt>
                        <dd>
                          {prescribedMedications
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
                    {visit.nextVisitAt ? (
                      <div>
                        <dt>次回受診予定</dt>
                        <dd>{formatDateTimeUtc(visit.nextVisitAt)}</dd>
                      </div>
                    ) : null}
                    {visit.memo ? (
                      <div>
                        <dt>備考</dt>
                        <dd>{visit.memo}</dd>
                      </div>
                    ) : null}
                  </dl>

                  <div className={styles.media}>
                    <MediaGallery
                      assets={(mediaByRecordId.get(visit.id) ?? []).map(
                        toMediaAssetView,
                      )}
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

      <Pagination
        page={page}
        totalPages={totalPages}
        getHref={(target) =>
          buildPageHref(`/cats/${catId}/hospital-visits`, target)
        }
      />

      {confirmNeuter ? (
        <NeuterStatusConfirmModal
          catId={catId}
          catName={cat.name}
          term={NEUTER_TERM[cat.sex]}
        />
      ) : null}
    </main>
  );
}
