import { WeightIcon } from "@canshi/shared/ui/RecordIcons";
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
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import {
  buildPageHref,
  paginate,
  parsePageParam,
} from "@/features/shared/pagination";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { recordIconTransition } from "@/features/shared/recordIconTransition";
import {
  formatBcs,
  INPUT_METHOD_LABEL,
  isBodyConditionScore,
} from "@/features/weight-records/domain/labels";
import { listWeightRecords } from "@/features/weight-records/infrastructure/queries";
import { deleteWeightRecordAction } from "@/features/weight-records/presentation/actions";
import { toWeightChartPoints } from "@/features/weight-records/presentation/chart";
import { WeightChart } from "@/features/weight-records/presentation/WeightChart";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const generateMetadata = catPageMetadata(
  (catName) => `${catName}の体重記録`,
);

type WeightRecordsPageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function WeightRecordsPage({
  params,
  searchParams,
}: WeightRecordsPageProps) {
  const { catId } = await params;
  const cat = await getAccessibleCat(catId);

  if (!cat) {
    notFound();
  }
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  const records = await listWeightRecords(catId);
  const { page: pageParam } = await searchParams;
  const {
    items: pagedRecords,
    page,
    totalPages,
  } = paginate(records, parsePageParam(pageParam));
  const contributorsByRecordId = await loadRecordContributors(
    "weight_record",
    pagedRecords.map((record) => record.id),
  );

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "体重記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading
          icon={WeightIcon}
          iconTransition={recordIconTransition("weight-records")}
        >
          {cat.name}の体重記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/weight-records/new`}
            variant="primary"
            className={styles.createButton}
            leftIcon={TbPlus}
          >
            記録する
          </ButtonLink>
        )}
      </div>

      {records.length > 0 && (
        <WeightChart
          points={toWeightChartPoints(records)}
          now={getNaiveUtcNow().toISOString()}
        />
      )}

      {records.length === 0 ? (
        <RecordEmptyState
          icon={WeightIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/weight-records/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだ体重記録がありません。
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
                          href={`/cats/${catId}/weight-records/${record.id}/edit`}
                          icon={TbPencil}
                          aria-label="編集する"
                          title="編集する"
                        />
                        <DeleteRecordButton
                          action={deleteWeightRecordAction.bind(
                            null,
                            catId,
                            record.id,
                          )}
                          title="体重記録の削除"
                          description="この体重記録を削除しますか？この操作は取り消せません。"
                          iconOnly
                        />
                      </>
                    )}
                  </div>
                </div>

                <dl className={styles.summary}>
                  <dt>
                    <ScaledIcon
                      icon={WeightIcon}
                      aria-hidden="true"
                      size={18}
                    />
                    体重
                  </dt>
                  <dd>
                    {record.catWeightKg.toFixed(2)}
                    <span>kg</span>
                  </dd>
                </dl>

                <dl className={styles.details}>
                  <div>
                    <dt>入力方法</dt>
                    <dd>{INPUT_METHOD_LABEL[record.inputMethod]}</dd>
                  </div>
                  {isBodyConditionScore(record.bcs) ? (
                    <div>
                      <dt>体型</dt>
                      <dd>{formatBcs(record.bcs)}</dd>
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
          buildPageHref(`/cats/${catId}/weight-records`, target)
        }
      />
    </main>
  );
}
