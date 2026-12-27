"use client";

import { FeedingScheduleIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { notFound, useRouter } from "next/navigation";
import { TbClock, TbPlus } from "react-icons/tb";
import {
  Breadcrumb,
  ButtonLink,
  Heading,
  RecordCard,
  RecordEmptyState,
} from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { HouseholdMemberActionButton } from "@/features/households/presentation/HouseholdMemberActionButton";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { FeedingScheduleForm } from "./FeedingScheduleForm";
import styles from "./FeedingSchedulesPage.module.css";
import {
  CreateFeedingScheduleDocument,
  DeleteFeedingScheduleDocument,
  FeedingSchedulesPageDocument,
  UpdateFeedingScheduleDocument,
} from "./feedingSchedules.generated";
import {
  addFeedingSchedule,
  saveFeedingScheduleNotify,
} from "./saveFeedingSchedule";

/** 家のごはんの時間。追加・お知らせの設定・削除を、この画面の中で行う */
export function FeedingSchedulesPage({ householdId }: { householdId: string }) {
  const query = useGraphqlQuery(FeedingSchedulesPageDocument, { householdId });
  const createFeedingSchedule = useGraphqlMutation(
    CreateFeedingScheduleDocument,
  );
  const updateFeedingSchedule = useGraphqlMutation(
    UpdateFeedingScheduleDocument,
  );
  const deleteFeedingSchedule = useGraphqlAction(
    DeleteFeedingScheduleDocument,
    query.reload,
  );
  // 通知の数やガイドのチェックなど、サーバーで作る部分にも反映する
  const router = useRouter();

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { household } = query.data;
  if (!household) {
    notFound();
  }
  const { feedingSchedules } = household;

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "家の設定", href: "/settings/households" },
          {
            label: household.name,
            href: `/settings/households/${household.id}`,
          },
          { label: "ごはんの時間" },
        ]}
      />

      <RecordPageHeading icon={FeedingScheduleIcon}>
        ごはんの時間
      </RecordPageHeading>

      <div className={styles.description}>
        <p>
          ごはんをあげる時間を登録すると、その時間にこの家のメンバーへお知らせします（日本時間）。
        </p>
        <p className={styles.note}>
          時間の前後にどのねこのごはんの記録もないときは、ごはんの時間の 1
          時間後（次のごはんの時間との中間のほうが早ければ中間）に「ごはんはあげましたか？」と確認します。
          この家のどれかのねこのごはんを記録すると、未対応のお知らせは完了になります。
        </p>
      </div>

      <section
        aria-labelledby="feeding-schedules-heading"
        className={styles.section}
      >
        <Heading level={2} size="md" id="feeding-schedules-heading">
          登録したごはんの時間
        </Heading>
        {feedingSchedules.length > 0 ? (
          <ul className={styles.schedules}>
            {feedingSchedules.map((schedule) => (
              <li key={schedule.id}>
                <RecordCard
                  className={styles.schedule}
                  aria-label={`${schedule.time}のごはんの時間`}
                >
                  <div className={styles.scheduleHeader}>
                    <h3 className={styles.time}>
                      <ScaledIcon icon={TbClock} size={20} aria-hidden="true" />
                      <time dateTime={schedule.time}>{schedule.time}</time>
                    </h3>
                    <HouseholdMemberActionButton
                      iconOnly
                      iconLabel={`${schedule.time}のごはんの時間を削除する`}
                      label="削除する"
                      title="ごはんの時間の削除"
                      description={`${schedule.time}のごはんの時間を削除しますか？この時間のお知らせは届かなくなります。`}
                      variant="danger"
                      successMessage={`${schedule.time}のごはんの時間を削除しました`}
                      action={() => deleteFeedingSchedule({ id: schedule.id })}
                    />
                  </div>
                  <FeedingScheduleForm
                    action={(_state, formData) =>
                      saveFeedingScheduleNotify(formData, async (input) => {
                        await updateFeedingSchedule({ id: schedule.id, input });
                        router.refresh();
                      })
                    }
                    schedule={schedule}
                  />
                </RecordCard>
              </li>
            ))}
          </ul>
        ) : (
          <RecordEmptyState
            icon={FeedingScheduleIcon}
            actions={
              <ButtonLink
                href="#feeding-schedule-new-heading"
                variant="primary"
                leftIcon={TbPlus}
              >
                ごはんの時間を追加する
              </ButtonLink>
            }
          >
            まだごはんの時間が登録されていません。
          </RecordEmptyState>
        )}
      </section>

      <Surface
        title="ごはんの時間を追加"
        titleId="feeding-schedule-new-heading"
        gap="md"
        icon={<ScaledIcon icon={TbPlus} size={20} aria-hidden="true" />}
      >
        <FeedingScheduleForm
          action={(_state, formData) =>
            addFeedingSchedule(formData, async (input) => {
              await createFeedingSchedule({
                input: { ...input, householdId: household.id },
              });
              // 追加したことを知らせる前に、一覧に出しておく
              await query.reload();
              router.refresh();
            })
          }
        />
      </Surface>
    </main>
  );
}
