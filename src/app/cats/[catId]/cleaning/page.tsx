import { BroomIcon } from "@canshi/shared/ui/RecordIcons";
import { notFound } from "next/navigation";
import { TbPencil, TbPlus } from "react-icons/tb";
import {
  Badge,
  Breadcrumb,
  Button,
  ButtonLink,
  IconButtonLink,
  RecordCard,
  RecordEmptyState,
} from "@/components/ui";
import { getAccessibleCat } from "@/features/auth/presentation/session";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { catPageMetadata } from "@/features/cats/presentation/catPageMetadata";
import { listCleaningTargetsWithStatus } from "@/features/cleaning/infrastructure/targetQueries";
import { quickCreateCleaningRecordAction } from "@/features/cleaning/presentation/recordActions";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { recordIconTransition } from "@/features/shared/recordIconTransition";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const generateMetadata = catPageMetadata(
  (catName) => `${catName}の掃除記録`,
);

type CleaningPageProps = {
  params: Promise<{ catId: string }>;
};

export default async function CleaningPage({ params }: CleaningPageProps) {
  const { catId } = await params;
  const cat = await getAccessibleCat(catId);

  if (!cat) {
    notFound();
  }
  // メモリーへ移した猫は、記録を見返すだけにする（対象の追加・編集、記録の追加の導線を出さない）
  const readOnly = isMemorialCat(cat);

  const statuses = await listCleaningTargetsWithStatus(catId, getNaiveUtcNow());
  const activeStatuses = statuses.filter((status) => status.target.isActive);
  const inactiveStatuses = statuses.filter((status) => !status.target.isActive);

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "掃除記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading
          icon={BroomIcon}
          iconTransition={recordIconTransition("cleaning")}
        >
          {cat.name}の掃除記録
        </RecordPageHeading>
        {readOnly ? null : (
          <div className={styles.headerActions}>
            <ButtonLink
              href={`/cats/${catId}/notification-settings`}
              variant="secondary"
            >
              通知設定
            </ButtonLink>
            <ButtonLink
              href={`/cats/${catId}/cleaning/targets/new`}
              variant="primary"
              leftIcon={TbPlus}
            >
              対象を追加する
            </ButtonLink>
          </div>
        )}
      </div>

      {statuses.length === 0 ? (
        <RecordEmptyState
          icon={BroomIcon}
          actions={
            readOnly ? undefined : (
              <ButtonLink
                href={`/cats/${catId}/cleaning/targets/new`}
                variant="primary"
              >
                最初の対象を追加する
              </ButtonLink>
            )
          }
        >
          まだ掃除対象が登録されていません。
        </RecordEmptyState>
      ) : (
        <ul className={styles.list}>
          {activeStatuses.map((status) => (
            <li key={status.target.id}>
              <RecordCard aria-label={status.target.name}>
                <div className={styles.recordHeader}>
                  <h2 className={styles.recordTitle}>{status.target.name}</h2>
                  {readOnly ? null : (
                    <IconButtonLink
                      href={`/cats/${catId}/cleaning/targets/${status.target.id}/edit`}
                      icon={TbPencil}
                      aria-label="編集する"
                      title="編集する"
                    />
                  )}
                </div>

                <dl className={styles.schedule}>
                  <div>
                    <dt>前回の実施日</dt>
                    <dd>
                      {status.lastPerformedAt
                        ? formatDateTimeUtc(status.lastPerformedAt)
                        : "未実施"}
                    </dd>
                  </div>
                  {readOnly ? null : (
                    <>
                      <hr className={styles.scheduleDivider} />
                      <div>
                        <dt>次回の予定日</dt>
                        <dd>
                          {status.nextDueAt
                            ? formatDateTimeUtc(status.nextDueAt)
                            : "未定（未実施のため）"}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>

                {!readOnly && (status.isOverdue || status.target.notifyTime) ? (
                  <div className={styles.badges}>
                    {status.isOverdue ? (
                      <Badge color="warning">期限超過</Badge>
                    ) : null}
                    {status.target.notifyTime ? (
                      <Badge>{status.target.notifyTime}に通知</Badge>
                    ) : null}
                  </div>
                ) : null}

                <div className={styles.actions}>
                  {readOnly ? null : (
                    <form
                      action={quickCreateCleaningRecordAction.bind(
                        null,
                        catId,
                        status.target.id,
                      )}
                    >
                      <Button type="submit" variant="primary">
                        今すぐ掃除した
                      </Button>
                    </form>
                  )}
                  <ButtonLink
                    href={`/cats/${catId}/cleaning/targets/${status.target.id}/records`}
                    variant="secondary"
                  >
                    記録を見る
                  </ButtonLink>
                </div>
              </RecordCard>
            </li>
          ))}
        </ul>
      )}

      {inactiveStatuses.length > 0 ? (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>無効な対象</h2>
          <ul className={styles.list}>
            {inactiveStatuses.map((status) => (
              <li key={status.target.id} className={styles.inactive}>
                <RecordCard aria-label={status.target.name}>
                  <div className={styles.recordHeader}>
                    <h2 className={styles.recordTitle}>{status.target.name}</h2>
                    {readOnly ? null : (
                      <IconButtonLink
                        href={`/cats/${catId}/cleaning/targets/${status.target.id}/edit`}
                        icon={TbPencil}
                        aria-label="編集する"
                        title="編集する"
                      />
                    )}
                  </div>
                  <div className={styles.actions}>
                    <ButtonLink
                      href={`/cats/${catId}/cleaning/targets/${status.target.id}/records`}
                      variant="secondary"
                    >
                      記録を見る
                    </ButtonLink>
                  </div>
                </RecordCard>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </main>
  );
}
