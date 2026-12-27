"use client";

import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbTrash } from "react-icons/tb";
import { ButtonLink } from "@/components/ui";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { Surface } from "@/features/shared/Surface";
import styles from "./DeleteAccountPage.module.css";
import { AccountDeletionAvailabilityDocument } from "./deleteAccount.generated";

/**
 * アカウント設定に出す、アカウントの削除への入口。公開するまでは、管理者だけに出す（#1053）。
 * 使えるかどうかの項目を GraphQL に足すと、公開した後も残り続けるため、削除の内容を読めるかどうかで決める。
 * 公開するときは、クエリごと外す
 */
export function DeleteAccountSection() {
  const query = useGraphqlQuery(
    AccountDeletionAvailabilityDocument,
    {},
    { ignoresNotFound: true },
  );
  if (query.status !== "success") {
    return null;
  }

  return (
    <Surface
      title="アカウントの削除"
      titleId="delete-account"
      titleSize="lg"
      icon={<ScaledIcon icon={TbTrash} aria-hidden="true" size={20} />}
      gap="md"
    >
      <p className={styles.note}>
        入っている家やねこの記録がどうなるかを確かめてから、アカウントを削除できます。
      </p>
      <div>
        <ButtonLink href="/settings/account/delete" variant="danger">
          アカウントを削除
        </ButtonLink>
      </div>
    </Surface>
  );
}
