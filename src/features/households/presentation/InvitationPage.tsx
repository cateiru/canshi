"use client";

import { HouseholdIcon } from "@canshi/shared/ui/RecordIcons";
import { useState } from "react";
import { ButtonLink } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { UserAvatar } from "@/features/users/presentation/UserAvatar";
import { HouseholdInvitationAcceptButton } from "./HouseholdInvitationAcceptButton";
import {
  AcceptHouseholdInvitationDocument,
  HouseholdInvitationPageDocument,
} from "./households.generated";
import styles from "./InvitationPage.module.css";

/**
 * 家への招待 URL を開いたときのページ。リンクのプレビューや先読みで招待が使われないよう、
 * 開いただけでは参加せず、「参加する」を押したときに参加する。
 * 未ログインのときは middleware がログイン画面へ送り、ログイン後にこのページへ戻る
 */
export function InvitationPage({ token }: { token: string }) {
  // 参加した後は、猫一覧へ移り終わるまで読み直さない（「すでにメンバーです」に変わって見えるため）
  const [hasAccepted, setHasAccepted] = useState(false);
  const query = useGraphqlQuery(
    HouseholdInvitationPageDocument,
    { token },
    { enabled: !hasAccepted },
  );
  const acceptInvitation = useGraphqlMutation(
    AcceptHouseholdInvitationDocument,
  );

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { viewer, householdInvitation: invitation } = query.data;

  return (
    <main className={styles.main}>
      <RecordPageHeading icon={HouseholdIcon}>家への招待</RecordPageHeading>

      {invitation.status === "VALID" ? (
        <Surface className={styles.content}>
          <div className={styles.diagram}>
            <div className={styles.node}>
              <UserAvatar
                name={viewer.name}
                iconMediaAssetId={viewer.iconImage?.id ?? null}
                size="md"
              />
              <span className={styles.nodeName}>{viewer.name}</span>
            </div>
            <span className={styles.connector} aria-hidden="true" />
            <div className={styles.node}>
              <span className={styles.householdIcon}>
                <HouseholdIcon size="60%" aria-hidden="true" />
              </span>
              <span className={styles.nodeName}>
                {invitation.householdName}
              </span>
            </div>
          </div>
          <p className={styles.message}>
            <UserAvatar
              name={invitation.createdByName ?? ""}
              iconMediaAssetId={null}
              iconUrl={invitation.createdByIconUrl}
              size="xs"
              className={styles.inviterAvatar}
            />
            <span>
              <strong>{invitation.createdByName}</strong>さんから「
              <strong>{invitation.householdName}</strong>」へ招待されています。
            </span>
          </p>
          <p className={styles.description}>
            参加すると、この家のねこの記録を見たり書いたりできるようになります。
          </p>
          {invitation.expiresAt ? (
            <p className={styles.expires}>
              有効期限:{" "}
              {formatDateTimeUtc(
                getNaiveUtcNow(new Date(invitation.expiresAt)),
              )}
            </p>
          ) : null}
          <div className={styles.decision}>
            <HouseholdInvitationAcceptButton
              householdName={invitation.householdName ?? ""}
              onAccept={async () => {
                await acceptInvitation({ token });
                setHasAccepted(true);
              }}
              onFailed={query.reload}
            />
            <ButtonLink href="/cats">キャンセル</ButtonLink>
          </div>
        </Surface>
      ) : invitation.status === "MEMBER" ? (
        <Surface className={styles.content}>
          <p>
            あなたはすでに「<strong>{invitation.householdName}</strong>
            」のメンバーです。
          </p>
          <div className={styles.actions}>
            <ButtonLink href={`/settings/households/${invitation.householdId}`}>
              家の設定を開く
            </ButtonLink>
          </div>
        </Surface>
      ) : (
        <Surface className={styles.content}>
          <p>
            この招待 URL
            は使えません。期限が切れているか、すでに使われているか、無効化されています。
          </p>
          <p className={styles.note}>
            招待した人に、新しい招待 URL を発行してもらってください。
          </p>
          <div className={styles.actions}>
            <ButtonLink href="/cats">トップへ</ButtonLink>
          </div>
        </Surface>
      )}
    </main>
  );
}
