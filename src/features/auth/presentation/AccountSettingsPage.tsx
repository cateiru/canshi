"use client";

import { AccountSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbDevices, TbLogout, TbPencil } from "react-icons/tb";
import {
  Badge,
  Breadcrumb,
  ButtonLink,
  Table,
  TableActionCell,
  TableActionHeader,
} from "@/components/ui";
import { DeleteAccountSection } from "@/features/account-deletion/presentation/DeleteAccountSection";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { UserAvatar } from "@/features/users/presentation/UserAvatar";
import styles from "./AccountSettingsPage.module.css";
import {
  AccountSettingsPageDocument,
  type AccountSettingsPageQuery,
} from "./account.generated";
import { LogoutAllDevicesButton } from "./LogoutAllDevicesButton";
import { LogoutButton } from "./LogoutButton";
import { SessionLogoutButton } from "./SessionLogoutButton";

type Viewer = AccountSettingsPageQuery["viewer"];

/** アカウント設定。プロフィールとログイン中の端末を表示し、ログアウトする */
export function AccountSettingsPage() {
  const query = useGraphqlQuery(AccountSettingsPageDocument, {});

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "アカウント設定" },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={AccountSettingsIcon}>
          アカウント設定
        </RecordPageHeading>
        <p className={styles.description}>
          あなたのプロフィールの確認と編集、ログインしている端末の確認とログアウトができます。
        </p>
      </header>

      {query.status === "success" ? (
        <>
          <Profile viewer={query.data.viewer} />
          <LoginSessions
            sessions={query.data.viewer.loginSessions}
            reload={query.reload}
          />
        </>
      ) : (
        <GraphqlQueryFallback query={query} />
      )}

      {/* 読み込めなかったときも、ログアウトはできるようにする */}
      {query.status === "loading" ? null : (
        <Surface
          title="ログアウト"
          titleId="logout"
          titleSize="lg"
          icon={<ScaledIcon icon={TbLogout} aria-hidden="true" size={20} />}
          gap="md"
        >
          <div className={styles.logoutItem}>
            <p className={styles.sectionDescription}>
              この端末からログアウトします。
            </p>
            <LogoutButton />
          </div>
          <div className={styles.logoutItem}>
            <p className={styles.sectionDescription}>
              この端末を含め、ログインしているすべての端末からログアウトします。端末をなくしたときなどに使ってください。
            </p>
            <div>
              <LogoutAllDevicesButton />
            </div>
          </div>
        </Surface>
      )}

      {query.status === "success" ? <DeleteAccountSection /> : null}
    </main>
  );
}

function Profile({ viewer: { id, name, iconImage } }: { viewer: Viewer }) {
  return (
    <Surface aria-label="プロフィール" className={styles.profile}>
      <UserAvatar
        name={name}
        iconMediaAssetId={iconImage?.id ?? null}
        size="md"
      />
      <dl className={styles.profileDetails}>
        <dt className={styles.srOnly}>名前</dt>
        <dd className={styles.userName}>{name}</dd>
        <dt className={styles.srOnly}>ユーザー ID</dt>
        <dd>
          <code className={styles.userId}>{id}</code>
        </dd>
      </dl>
      <ButtonLink
        href="/settings/account/profile"
        leftIcon={TbPencil}
        className={styles.editButton}
      >
        編集
      </ButtonLink>
    </Surface>
  );
}

function LoginSessions({
  sessions,
  reload,
}: {
  sessions: Viewer["loginSessions"];
  reload: () => Promise<void>;
}) {
  return (
    <Surface
      title="ログイン中の端末"
      titleId="login-sessions"
      titleSize="lg"
      icon={<ScaledIcon icon={TbDevices} aria-hidden="true" size={20} />}
      gap="sm"
    >
      <p className={styles.sectionDescription}>
        このアカウントでログインしている端末です。心当たりのない端末や、使わなくなった端末はログアウトできます。
      </p>
      <Table aria-labelledby="login-sessions">
        <thead>
          <tr>
            <th scope="col">端末</th>
            <th scope="col">ログイン日時</th>
            <TableActionHeader />
          </tr>
        </thead>
        <tbody>
          {sessions.map(({ id, deviceName, isCurrent, ...session }) => {
            const loggedInAt = formatDateTimeUtc(
              getNaiveUtcNow(new Date(session.loggedInAt)),
            );
            return (
              <tr key={id}>
                <th scope="row" className={styles.deviceName}>
                  <span className={styles.deviceNameInner}>
                    {deviceName}
                    {isCurrent ? <Badge color="accent">この端末</Badge> : null}
                  </span>
                </th>
                <td className={styles.loggedInAt}>{loggedInAt}</td>
                <TableActionCell>
                  {isCurrent ? null : (
                    <SessionLogoutButton
                      sessionId={id}
                      deviceName={deviceName}
                      loggedInAt={loggedInAt}
                      reload={reload}
                    />
                  )}
                </TableActionCell>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </Surface>
  );
}
