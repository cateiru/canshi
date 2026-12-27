"use client";

import {
  FeedingPresetIcon,
  FeedingScheduleIcon,
  FoodProductIcon,
  HouseholdIcon,
  MemoLabelIcon,
  RecordExportIcon,
} from "@canshi/shared/ui/RecordIcons";
import { notFound, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Badge,
  Breadcrumb,
  NavCard,
  Table,
  TableActionCell,
  TableActionHeader,
} from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlDeleteAndLeave } from "@/features/graphql/presentation/client/useGraphqlDelete";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { memoLabelsPath } from "@/features/memo-records/presentation/paths";
import { recordExportsPath } from "@/features/record-exports/presentation/paths";
import { getNaiveUtcNow, splitDateTimeUtc } from "@/features/shared/datetime";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { UserAvatar } from "@/features/users/presentation/UserAvatar";
import { HOUSEHOLD_INVITATION_MAX_AGE_SECONDS } from "../domain/household";
import {
  HOUSEHOLD_HAS_CATS_MESSAGE,
  HOUSEHOLD_ROLE_LABEL,
} from "../domain/labels";
import { DeleteHouseholdButton } from "./DeleteHouseholdButton";
import { HouseholdInvitationIssueButton } from "./HouseholdInvitationIssueButton";
import { HouseholdMemberActionButton } from "./HouseholdMemberActionButton";
import { HouseholdNameForm } from "./HouseholdNameForm";
import styles from "./HouseholdPage.module.css";
import {
  DeleteHouseholdDocument,
  HouseholdPageDocument,
  LeaveHouseholdDocument,
  RemoveHouseholdMemberDocument,
  RevokeHouseholdInvitationDocument,
  TransferHouseholdOwnershipDocument,
  UpdateHouseholdDocument,
} from "./households.generated";
import { saveHouseholdName } from "./saveHousehold";

const HOUSEHOLDS_PATH = "/settings/households";

/** 家の設定。名前・メンバー・招待などを管理する */
export function HouseholdPage({ householdId }: { householdId: string }) {
  const router = useRouter();
  // 家から抜けた・家を削除した後は、家の一覧へ移り終わるまで読み直さない（見つからず、404 のページが見えてしまうため）
  const [hasLeft, setHasLeft] = useState(false);
  const query = useGraphqlQuery(
    HouseholdPageDocument,
    { id: householdId },
    { enabled: !hasLeft },
  );
  const updateHousehold = useGraphqlMutation(UpdateHouseholdDocument);
  const removeMember = useGraphqlAction(
    RemoveHouseholdMemberDocument,
    query.reload,
  );
  const transferOwnership = useGraphqlAction(
    TransferHouseholdOwnershipDocument,
    query.reload,
  );
  const revokeInvitation = useGraphqlAction(
    RevokeHouseholdInvitationDocument,
    query.reload,
  );
  const leaveHousehold = useGraphqlDeleteAndLeave(
    LeaveHouseholdDocument,
    HOUSEHOLDS_PATH,
  );
  const deleteHousehold = useGraphqlDeleteAndLeave(
    DeleteHouseholdDocument,
    HOUSEHOLDS_PATH,
  );

  /** 家から抜ける・家を削除する。できなければ、今の内容を読み直して画面に残る */
  const exitWith = async (exit: typeof leaveHousehold) => {
    const result = await exit({ id: householdId });
    if (result.redirectTo) {
      setHasLeft(true);
    } else {
      await query.reload();
    }
    return result;
  };

  const saveName = (formData: FormData) =>
    saveHouseholdName(formData, async (input) => {
      await updateHousehold({ id: householdId, input });
      // サーバーで作る画面に、前の名前を残さない
      router.refresh();
    });

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { viewer, household } = query.data;
  if (!household) {
    notFound();
  }
  const isOwner = household.viewerRole === "OWNER";
  const { invitations } = household;
  const hasCats = household.cats.length > 0;

  return (
    <main className={styles.main}>
      <PageTitle>{household.name}</PageTitle>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "家の設定", href: "/settings/households" },
          { label: household.name },
        ]}
      />

      <RecordPageHeading icon={HouseholdIcon}>
        {household.name}
      </RecordPageHeading>

      <Surface title="基本情報" titleId="household-basic-heading" gap="md">
        {isOwner ? (
          <HouseholdNameForm action={saveName} name={household.name} />
        ) : (
          <p className={styles.note}>
            家の名前を変えられるのはオーナーだけです。
          </p>
        )}
      </Surface>

      <Surface title="メンバー" titleId="household-members-heading" gap="md">
        <Table aria-labelledby="household-members-heading">
          <thead>
            <tr>
              <th scope="col">名前</th>
              <TableActionHeader />
            </tr>
          </thead>
          <tbody>
            {household.members.map((member) => {
              const role = fromGraphqlEnum(member.role);
              const isSelf = member.userId === viewer.id;
              return (
                <tr key={member.userId}>
                  <th scope="row" className={styles.memberName}>
                    <span className={styles.memberNameInner}>
                      <UserAvatar
                        name={member.name}
                        iconMediaAssetId={member.iconMediaAssetId}
                      />
                      <span className={styles.memberLabel}>
                        <span>
                          {member.name}
                          {isSelf ? "（あなた）" : null}
                        </span>
                        <Badge color={role === "owner" ? "accent" : "info"}>
                          {HOUSEHOLD_ROLE_LABEL[role]}
                        </Badge>
                      </span>
                    </span>
                  </th>
                  <TableActionCell>
                    {isOwner && role === "member" ? (
                      <>
                        <HouseholdMemberActionButton
                          label="オーナーにする"
                          title="オーナーの移譲"
                          description={`「${member.name}」を家のオーナーにしますか？あなたはオーナーではなくなり、家の名前やメンバーを管理できなくなります。`}
                          successMessage={`「${member.name}」を家のオーナーにしました`}
                          action={() =>
                            transferOwnership({
                              householdId,
                              userId: member.userId,
                            })
                          }
                        />
                        <HouseholdMemberActionButton
                          label="家から外す"
                          title="メンバーを外す"
                          description={`「${member.name}」を家から外しますか？外したメンバーは、この家のねこを見られなくなり、通知も届かなくなります。`}
                          variant="danger"
                          successMessage={`「${member.name}」を家から外しました`}
                          action={() =>
                            removeMember({
                              householdId,
                              userId: member.userId,
                            })
                          }
                        />
                      </>
                    ) : null}
                    {isSelf && role === "member" ? (
                      <HouseholdMemberActionButton
                        label="家から抜ける"
                        title="家から抜ける"
                        description={`「${household.name}」から抜けますか？この家のねこを見られなくなり、通知も届かなくなります。`}
                        variant="danger"
                        successMessage={`「${household.name}」から抜けました`}
                        action={async () => {
                          const { redirectTo } = await exitWith(leaveHousehold);
                          // できなかった理由は知らせ済み
                          return redirectTo ? { redirectTo } : false;
                        }}
                      />
                    ) : null}
                  </TableActionCell>
                </tr>
              );
            })}
          </tbody>
        </Table>
        {isOwner ? (
          <p className={styles.note}>
            オーナーは家から抜けられません。抜けるときは、先にほかのメンバーをオーナーにしてください。
          </p>
        ) : null}
      </Surface>

      <Surface title="ごはん" titleId="household-food-heading" gap="md">
        <nav aria-label="ごはんの設定">
          <ul className={styles.navList}>
            <li>
              <NavCard
                href={`/food-products?householdId=${encodeURIComponent(household.id)}`}
                icon={FoodProductIcon}
                title="ごはん商品一覧"
                titleAs="h3"
                description="この家のごはんの記録に使う商品を登録・編集します。"
              />
            </li>
            <li>
              <NavCard
                href={`/settings/households/${household.id}/feeding-schedules`}
                icon={FeedingScheduleIcon}
                title="ごはんの時間"
                titleAs="h3"
                description="ごはんをあげる時間を登録し、時間のお知らせと記録の確認を設定します。"
              />
            </li>
            <li>
              <NavCard
                href={`/feeding-presets?householdId=${encodeURIComponent(household.id)}`}
                icon={FeedingPresetIcon}
                title="ごはんプリセット一覧"
                titleAs="h3"
                description="この家でよく使うごはんの組み合わせと量を登録・編集します。"
              />
            </li>
          </ul>
        </nav>
      </Surface>

      <Surface title="記録" titleId="household-records-heading" gap="md">
        <nav aria-label="記録の設定">
          <ul className={styles.navList}>
            <li>
              <NavCard
                href={memoLabelsPath(household.id)}
                icon={MemoLabelIcon}
                title="メモのラベル"
                titleAs="h3"
                description="この家のねこのメモに付けるラベルを登録・編集します。"
              />
            </li>
            <li>
              <NavCard
                href={recordExportsPath(household.id)}
                icon={RecordExportIcon}
                title="記録の出力"
                titleAs="h3"
                description="この家のねこの記録を CSV ファイルに書き出してダウンロードします。"
              />
            </li>
          </ul>
        </nav>
      </Surface>

      {invitations ? (
        <Surface title="招待" titleId="household-invitations-heading" gap="md">
          <p className={styles.note}>
            招待 URL を開いた人が、この家にメンバーとして参加できます。1 つの
            URL で参加できるのは 1 人だけで、発行から{" "}
            {HOUSEHOLD_INVITATION_MAX_AGE_SECONDS / (24 * 60 * 60)}{" "}
            日で使えなくなります。
          </p>
          <div>
            <HouseholdInvitationIssueButton
              householdName={household.name}
              householdId={householdId}
            />
          </div>
          {invitations.length > 0 ? (
            <Table aria-label="まだ使われていない招待">
              <thead>
                <tr>
                  <th scope="col">有効期限</th>
                  <th scope="col">発行</th>
                  <TableActionHeader />
                </tr>
              </thead>
              <tbody>
                {invitations.map((invitation) => (
                  <tr key={invitation.id}>
                    <td className={styles.dateTime}>
                      <DateTimeText dateTime={invitation.expiresAt} />
                    </td>
                    <td>
                      <span className={styles.issued}>
                        {invitation.createdByName}
                        <span className={styles.issuedAt}>
                          <DateTimeText dateTime={invitation.createdAt} />
                        </span>
                      </span>
                    </td>
                    <TableActionCell>
                      <HouseholdMemberActionButton
                        label="無効化する"
                        title="招待の無効化"
                        description="この招待を無効化しますか？無効化した招待 URL を開いても、家には参加できなくなります。"
                        variant="danger"
                        successMessage="招待を無効化しました"
                        action={() =>
                          revokeInvitation({ householdId, id: invitation.id })
                        }
                      />
                    </TableActionCell>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className={styles.note}>まだ使われていない招待はありません。</p>
          )}
        </Surface>
      ) : null}

      {isOwner ? (
        <Surface title="家の削除" titleId="household-delete-heading" gap="md">
          <p className={styles.note}>
            {hasCats
              ? HOUSEHOLD_HAS_CATS_MESSAGE
              : "家を削除すると、この家の支出記録・ごはん商品・ごはんプリセット・ごはんの時間・メモのラベル・招待もすべて削除されます。"}
          </p>
          <div>
            <DeleteHouseholdButton
              action={() => exitWith(deleteHousehold)}
              householdName={household.name}
              isDisabled={hasCats}
            />
          </div>
        </Surface>
      ) : null}
    </main>
  );
}

/** 狭い画面でも日付の途中（「-」の後ろ）では折り返さず、日付と時刻の間でだけ折り返す */
function DateTimeText({ dateTime }: { dateTime: string }) {
  const { date: day, time } = splitDateTimeUtc(
    getNaiveUtcNow(new Date(dateTime)),
  );
  return (
    <>
      <span className={styles.noWrap}>{day}</span>{" "}
      <span className={styles.noWrap}>{time}</span>
    </>
  );
}
