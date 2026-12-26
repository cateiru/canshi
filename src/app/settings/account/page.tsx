import { AccountSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { TbDevices, TbLogout, TbPencil, TbTrash } from "react-icons/tb";
import {
  Badge,
  Breadcrumb,
  Button,
  ButtonLink,
  Table,
  TableActionCell,
  TableActionHeader,
} from "@/components/ui";
import { canDeleteAccount } from "@/features/account-deletion/domain/availability";
import { formatDeviceName } from "@/features/auth/domain/deviceName";
import { SESSION_COOKIE_NAME } from "@/features/auth/domain/sessionToken";
import { listUserSessions } from "@/features/auth/infrastructure/sessions";
import { logoutAction } from "@/features/auth/presentation/actions";
import { LogoutAllDevicesButton } from "@/features/auth/presentation/LogoutAllDevicesButton";
import { SessionLogoutButton } from "@/features/auth/presentation/SessionLogoutButton";
import { requireUser } from "@/features/auth/presentation/session";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { UserAvatar } from "@/features/users/presentation/UserAvatar";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "アカウント設定",
};

export const dynamic = "force-dynamic";

export default async function AccountSettingsPage() {
  const user = await requireUser();
  const sessions = await listUserSessions(
    user.id,
    (await cookies()).get(SESSION_COOKIE_NAME)?.value,
  );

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

      <Surface aria-label="プロフィール" className={styles.profile}>
        <UserAvatar
          name={user.name}
          iconMediaAssetId={user.iconMediaAssetId}
          size="md"
        />
        <dl className={styles.profileDetails}>
          <dt className={styles.srOnly}>名前</dt>
          <dd className={styles.userName}>{user.name}</dd>
          <dt className={styles.srOnly}>ユーザー ID</dt>
          <dd>
            <code className={styles.userId}>{user.id}</code>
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
            {sessions.map((session) => {
              const deviceName = formatDeviceName(session.userAgent);
              const loggedInAt = formatDateTimeUtc(
                getNaiveUtcNow(session.createdAt),
              );
              return (
                <tr key={session.id}>
                  <th scope="row" className={styles.deviceName}>
                    <span className={styles.deviceNameInner}>
                      {deviceName}
                      {session.isCurrent ? (
                        <Badge color="accent">この端末</Badge>
                      ) : null}
                    </span>
                  </th>
                  <td className={styles.loggedInAt}>{loggedInAt}</td>
                  <TableActionCell>
                    {session.isCurrent ? null : (
                      <SessionLogoutButton
                        sessionId={session.id}
                        deviceName={deviceName}
                        loggedInAt={loggedInAt}
                      />
                    )}
                  </TableActionCell>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Surface>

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
          <form action={logoutAction}>
            <Button type="submit" variant="primary">
              ログアウト
            </Button>
          </form>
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

      {/* 公開するまでは、管理者だけに出す（#1053） */}
      {canDeleteAccount(user) ? (
        <Surface
          title="アカウントの削除"
          titleId="delete-account"
          titleSize="lg"
          icon={<ScaledIcon icon={TbTrash} aria-hidden="true" size={20} />}
          gap="md"
        >
          <p className={styles.sectionDescription}>
            入っている家やねこの記録がどうなるかを確かめてから、アカウントを削除できます。
          </p>
          <div>
            <ButtonLink href="/settings/account/delete" variant="danger">
              アカウントを削除
            </ButtonLink>
          </div>
        </Surface>
      ) : null}
    </main>
  );
}
