"use client";

import {
  AccountSettingsIcon,
  HouseholdIcon,
  RecordExportIcon,
} from "@canshi/shared/ui/RecordIcons";
import { useState } from "react";
import { Breadcrumb, NavCard, Select } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { INQUIRIES_PATH } from "@/features/inquiries/domain/inquiryNotification";
import { Link } from "@/features/navigation/Link";
import { recordExportsPath } from "@/features/record-exports/presentation/paths";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { DeleteAccountButton } from "./DeleteAccountButton";
import styles from "./DeleteAccountPage.module.css";
import {
  DeleteAccountPageDocument,
  type DeleteAccountPageQuery,
} from "./deleteAccount.generated";

export type HouseholdPlan =
  DeleteAccountPageQuery["viewer"]["accountDeletion"]["households"][number];

/** アカウントの削除。入っている家がどうなるかを確かめ、引き継ぐ人を選んでから削除する */
export function DeleteAccountPage() {
  const query = useGraphqlQuery(DeleteAccountPageDocument, {});

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "アカウント設定", href: "/settings/account" },
          { label: "アカウントを削除" },
        ]}
      />
      <header className={styles.header}>
        <RecordPageHeading icon={AccountSettingsIcon}>
          アカウントを削除
        </RecordPageHeading>
        <p className={styles.note}>
          アカウントを削除すると、ログインできなくなり、元に戻せません。
        </p>
      </header>
      {query.status === "success" ? (
        <DeletionPlan
          plan={query.data.viewer.accountDeletion}
          reload={query.reload}
        />
      ) : (
        <GraphqlQueryFallback query={query} />
      )}
    </main>
  );
}

function DeletionPlan({
  plan: { version, households },
  reload,
}: {
  plan: DeleteAccountPageQuery["viewer"]["accountDeletion"];
  reload: () => Promise<void>;
}) {
  // 家の ID → 選んだ次のオーナー。選んだ人が家からいなくなっていたら、先頭の人に戻す
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const successorOf = ({ household, successorCandidates }: HouseholdPlan) =>
    successorCandidates.find(({ userId }) => userId === chosen[household.id]) ??
    successorCandidates[0];

  const deleted = households.filter(({ action }) => action === "DELETE");
  const transferred = households.filter(({ action }) => action === "TRANSFER");
  const left = households.filter(({ action }) => action === "LEAVE");
  const isAlone = households.length === 1;

  return (
    <>
      {deleted.length > 0 ? (
        <Surface
          title={isAlone ? "一緒に削除されるもの" : "一緒に削除される家"}
          titleId="deleted-households"
          gap="md"
        >
          <HouseholdList
            households={deleted}
            describe={({ household }) =>
              household.cats.length > 0
                ? `ねこ ${household.cats.length} 匹と、記録・写真もすべて`
                : "ごはん商品や支出の記録もすべて"
            }
          />
          <p className={styles.note}>
            {isAlone
              ? "あなただけの家は、アカウントと一緒に削除します。先にねこや家を削除する必要はありません。"
              : "あなただけの家です。残したいときは、先に家族を招待してください。"}
          </p>
        </Surface>
      ) : null}

      {transferred.map((plan) => (
        <Surface
          key={plan.household.id}
          title={`${plan.household.name}を引き継ぐ人`}
          titleId={`successor-${plan.household.id}`}
          gap="md"
        >
          <Select
            label="次のオーナー"
            options={plan.successorCandidates.map(({ userId, name }) => ({
              value: userId,
              label: name,
            }))}
            value={successorOf(plan)?.userId}
            onChange={(userId) =>
              setChosen((current) => ({
                ...current,
                [plan.household.id]: String(userId),
              }))
            }
            description="ほかのメンバーがいる家は、ねこと記録ごと残ります。"
          />
        </Surface>
      ))}

      {left.length > 0 ? (
        <Surface title="自動で抜ける家" titleId="left-households" gap="md">
          <HouseholdList
            households={left}
            describe={() => "メンバーから外れます"}
          />
          <p className={styles.note}>
            家に残した記録と、記録した人の履歴は、家のほかのメンバーが引き続き見られます。
          </p>
        </Surface>
      ) : null}

      {households.length > 0 ? (
        <Surface
          title="残しておきたい記録があるとき"
          titleId="record-exports"
          gap="md"
        >
          <ul className={styles.list}>
            {households.map(({ household }) => (
              <li key={household.id}>
                <NavCard
                  href={recordExportsPath(household.id)}
                  icon={RecordExportIcon}
                  title={`${household.name}の記録の出力`}
                />
              </li>
            ))}
          </ul>
        </Surface>
      ) : null}

      <div className={styles.actions}>
        <DeleteAccountButton
          version={version}
          households={households.map((plan) => ({
            ...plan,
            successor:
              plan.action === "TRANSFER" ? successorOf(plan) : undefined,
          }))}
          reload={reload}
        />
        <p className={styles.note}>
          削除できないときは、
          <Link href={INQUIRIES_PATH} className={styles.link}>
            お問い合わせ
          </Link>
          からお知らせください。
        </p>
      </div>
    </>
  );
}

function HouseholdList({
  households,
  describe,
}: {
  households: HouseholdPlan[];
  describe: (plan: HouseholdPlan) => string;
}) {
  return (
    <ul className={styles.list}>
      {households.map((plan) => (
        <li key={plan.household.id} className={styles.household}>
          <HouseholdIcon className={styles.householdIcon} aria-hidden="true" />
          <div>
            <p className={styles.householdName}>{plan.household.name}</p>
            <p className={styles.note}>{describe(plan)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
