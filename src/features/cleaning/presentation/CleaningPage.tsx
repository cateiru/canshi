"use client";

import { BroomIcon } from "@canshi/shared/ui/RecordIcons";
import { notFound } from "next/navigation";
import { useTransition } from "react";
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
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import styles from "./CleaningPage.module.css";
import {
  CleaningPageDocument,
  CreateCleaningRecordNowDocument,
} from "./cleaningTargets.generated";

/** 掃除対象の一覧 */
export function CleaningPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(CleaningPageDocument, { catId });
  const createRecordNow = useGraphqlAction(
    CreateCleaningRecordNowDocument,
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
  // メモリーへ移した猫は、記録を見返すだけにする（対象の追加・編集、記録の追加の導線を出さない）
  const readOnly = isMemorialCat(cat);
  const activeTargets = cat.cleaningTargets.filter(({ isActive }) => isActive);
  const inactiveTargets = cat.cleaningTargets.filter(
    ({ isActive }) => !isActive,
  );

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の掃除記録`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "掃除記録" },
        ]}
      />

      <div className={styles.header}>
        <RecordPageHeading icon={BroomIcon}>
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

      {cat.cleaningTargets.length === 0 ? (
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
          {activeTargets.map((target) => (
            <li key={target.id}>
              <RecordCard aria-label={target.name}>
                <div className={styles.recordHeader}>
                  <h2 className={styles.recordTitle}>{target.name}</h2>
                  {readOnly ? null : (
                    <IconButtonLink
                      href={`/cats/${catId}/cleaning/targets/${target.id}/edit`}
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
                      {target.lastPerformedDate
                        ? `${target.lastPerformedDate} ${target.lastPerformedTime}`
                        : "未実施"}
                    </dd>
                  </div>
                  {readOnly ? null : (
                    <>
                      <hr className={styles.scheduleDivider} />
                      <div>
                        <dt>次回の予定日</dt>
                        <dd>
                          {target.nextDueDate
                            ? `${target.nextDueDate} ${target.nextDueTime}`
                            : "未定（未実施のため）"}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>

                {!readOnly && (target.isOverdue || target.notifyTime) ? (
                  <div className={styles.badges}>
                    {target.isOverdue ? (
                      <Badge color="warning">期限超過</Badge>
                    ) : null}
                    {target.notifyTime ? (
                      <Badge>{target.notifyTime}に通知</Badge>
                    ) : null}
                  </div>
                ) : null}

                <div className={styles.actions}>
                  {readOnly ? null : (
                    <CleanedNowButton
                      action={() =>
                        createRecordNow({ catId, cleaningTargetId: target.id })
                      }
                    />
                  )}
                  <ButtonLink
                    href={`/cats/${catId}/cleaning/targets/${target.id}/records`}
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

      {inactiveTargets.length > 0 ? (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>無効な対象</h2>
          <ul className={styles.list}>
            {inactiveTargets.map((target) => (
              <li key={target.id} className={styles.inactive}>
                <RecordCard aria-label={target.name}>
                  <div className={styles.recordHeader}>
                    <h2 className={styles.recordTitle}>{target.name}</h2>
                    {readOnly ? null : (
                      <IconButtonLink
                        href={`/cats/${catId}/cleaning/targets/${target.id}/edit`}
                        icon={TbPencil}
                        aria-label="編集する"
                        title="編集する"
                      />
                    )}
                  </div>
                  <div className={styles.actions}>
                    <ButtonLink
                      href={`/cats/${catId}/cleaning/targets/${target.id}/records`}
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

/** 今の日時で掃除を記録するボタン。一覧が新しくなるまで押せなくし、二重に記録しない */
function CleanedNowButton({ action }: { action: () => Promise<unknown> }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      variant="primary"
      isDisabled={isPending}
      onPress={() => {
        startTransition(async () => {
          await action();
        });
      }}
    >
      今すぐ掃除した
    </Button>
  );
}
