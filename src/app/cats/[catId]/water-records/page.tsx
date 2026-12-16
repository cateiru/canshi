import { WaterIcon } from "@canshi/shared/ui/RecordIcons";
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
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { catPageMetadata } from "@/features/cats/presentation/catPageMetadata";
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
import {
  MEASUREMENT_METHOD_LABEL,
  SUBJECTIVE_AMOUNT_LABEL,
} from "@/features/water-records/domain/labels";
import { listWaterRecords } from "@/features/water-records/infrastructure/queries";
import { deleteWaterRecordAction } from "@/features/water-records/presentation/actions";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const generateMetadata = catPageMetadata(
  (catName) => `${catName}の水の記録`,
);

type WaterRecordsPageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function WaterRecordsPage({
  params,
  searchParams,
}: WaterRecordsPageProps) {
  const { catId } = await params;
  const cat = await getAccessibleCat(catId);

  if (!cat) {
    notFound();
  }
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  const records = await listWaterRecords(catId);
  const { page: pageParam } = await searchParams;
  const {
    items: pagedRecords,
    page,
    totalPages,
  } = paginate(records, parsePageParam(pageParam));
  const contributorsByRecordId = await loadRecordContributors(
    "water_record",
    pagedRecords.map((record) => record.id),
  );

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "水の記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading
          icon={WaterIcon}
          iconTransition={recordIconTransition("water-records")}
        >
          {cat.name}の水の記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/water-records/new`}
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
          icon={WaterIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/water-records/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだ水の記録がありません。
        </RecordEmptyState>
      ) : (
        <ul className={styles.list}>
          {pagedRecords.map((record) => (
            <li key={record.id}>
              <RecordCard aria-label={formatDateTimeUtc(record.occurredAt)}>
                <div className={styles.recordHeader}>
                  <h2 className={styles.recordDate}>
                    <ScaledIcon icon={TbClock} aria-hidden="true" size={18} />
                    <time dateTime={record.occurredAt.toISOString()}>
                      {formatDateTimeUtc(record.occurredAt)}
                    </time>
                  </h2>
                  <div className={styles.cardActions}>
                    <RecordContributors
                      contributors={contributorsByRecordId.get(record.id)}
                    />
                    {readOnly ? null : (
                      <>
                        <IconButtonLink
                          href={`/cats/${catId}/water-records/${record.id}/edit`}
                          icon={TbPencil}
                          aria-label="編集する"
                          title="編集する"
                        />
                        <DeleteRecordButton
                          action={deleteWaterRecordAction.bind(
                            null,
                            catId,
                            record.id,
                          )}
                          title="水の記録の削除"
                          description="この水の記録を削除しますか？この操作は取り消せません。"
                          iconOnly
                        />
                      </>
                    )}
                  </div>
                </div>

                <dl className={styles.summary} aria-label="給水の合計">
                  <div>
                    <dt>
                      <ScaledIcon
                        icon={WaterIcon}
                        aria-hidden="true"
                        size={18}
                      />
                      給水量
                    </dt>
                    <dd>
                      {record.suppliedAmountMl}
                      <span>ml</span>
                    </dd>
                  </div>
                  <div>
                    <dt>
                      <ScaledIcon
                        icon={WaterIcon}
                        aria-hidden="true"
                        size={18}
                      />
                      推定飲水量
                      {record.hasSpill ? (
                        <span className={styles.estimate}>（参考値）</span>
                      ) : null}
                    </dt>
                    <dd>
                      {record.estimatedIntakeMl != null
                        ? record.estimatedIntakeMl
                        : "―"}
                      <span>ml</span>
                    </dd>
                  </div>
                </dl>

                <dl className={styles.details}>
                  <div>
                    <dt>残量</dt>
                    <dd>
                      {record.remainingAmountMl != null
                        ? `${record.remainingAmountMl} ml`
                        : "未入力"}
                    </dd>
                  </div>
                  <div>
                    <dt>測定方法</dt>
                    <dd>
                      {MEASUREMENT_METHOD_LABEL[record.measurementMethod]}
                    </dd>
                  </div>
                  <div>
                    <dt>水交換</dt>
                    <dd>{record.wasWaterChanged ? "あり" : "なし"}</dd>
                  </div>
                  {record.subjectiveAmount ? (
                    <div>
                      <dt>主観評価</dt>
                      <dd>
                        {SUBJECTIVE_AMOUNT_LABEL[record.subjectiveAmount]}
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
              </RecordCard>
            </li>
          ))}
        </ul>
      )}

      <Pagination
        page={page}
        totalPages={totalPages}
        getHref={(target) =>
          buildPageHref(`/cats/${catId}/water-records`, target)
        }
      />
    </main>
  );
}
