import { VomitIcon } from "@canshi/shared/ui/RecordIcons";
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
import { VOMIT_RECORD_MEDIA_TYPE } from "@/features/vomit-records/domain/media";
import { listVomitRecords } from "@/features/vomit-records/infrastructure/queries";
import { deleteVomitRecordAction } from "@/features/vomit-records/presentation/actions";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const generateMetadata = catPageMetadata(
  (catName) => `${catName}の嘔吐記録`,
);

type VomitRecordsPageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function VomitRecordsPage({
  params,
  searchParams,
}: VomitRecordsPageProps) {
  const { catId } = await params;
  const cat = await getAccessibleCat(catId);

  if (!cat) {
    notFound();
  }
  // メモリーへ移した猫は、記録を見返すだけにする（追加・編集・削除の導線を出さない）
  const readOnly = isMemorialCat(cat);

  const records = await listVomitRecords(catId);
  const { page: pageParam } = await searchParams;
  const {
    items: pagedRecords,
    page,
    totalPages,
  } = paginate(records, parsePageParam(pageParam));
  const contributorsByRecordId = await loadRecordContributors(
    "vomit_record",
    pagedRecords.map((record) => record.id),
  );
  const mediaByRecordId = await listMediaAssetsByRecords(
    VOMIT_RECORD_MEDIA_TYPE,
    pagedRecords.map((record) => record.id),
  );

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "嘔吐記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading
          icon={VomitIcon}
          iconTransition={recordIconTransition("vomit-records")}
        >
          {cat.name}の嘔吐記録
        </RecordPageHeading>
        {readOnly ? null : (
          <ButtonLink
            href={`/cats/${catId}/vomit-records/new`}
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
          icon={VomitIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/vomit-records/new`}
                variant="primary"
                className={styles.createButton}
              >
                最初の記録をする
              </ButtonLink>
            )
          }
        >
          まだ嘔吐記録がありません。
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
                          href={`/cats/${catId}/vomit-records/${record.id}/edit`}
                          icon={TbPencil}
                          aria-label="編集する"
                          title="編集する"
                        />
                        <DeleteRecordButton
                          action={deleteVomitRecordAction.bind(
                            null,
                            catId,
                            record.id,
                          )}
                          title="嘔吐記録の削除"
                          description="この嘔吐記録を削除しますか？この操作は取り消せません。"
                          iconOnly
                        />
                      </>
                    )}
                  </div>
                </div>

                <dl className={styles.details}>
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
                    assets={(mediaByRecordId.get(record.id) ?? []).map(
                      toMediaAssetView,
                    )}
                    title="嘔吐の写真"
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
        getHref={(target) =>
          buildPageHref(`/cats/${catId}/vomit-records`, target)
        }
      />
    </main>
  );
}
