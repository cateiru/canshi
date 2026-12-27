"use client";

import { HouseholdIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbPlus } from "react-icons/tb";
import { Breadcrumb, ButtonLink, NavCard } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { HOUSEHOLD_ROLE_LABEL } from "../domain/labels";
import styles from "./HouseholdsPage.module.css";
import { HouseholdsPageDocument } from "./households.generated";

/** 所属している家の一覧 */
export function HouseholdsPage() {
  const query = useGraphqlQuery(HouseholdsPageDocument, {});

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { households } = query.data;

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "家の設定" },
        ]}
      />

      <header className={styles.header}>
        <div className={styles.titleRow}>
          <RecordPageHeading icon={HouseholdIcon}>家の設定</RecordPageHeading>
          <ButtonLink
            href="/settings/households/new"
            variant="primary"
            leftIcon={TbPlus}
          >
            家を作成する
          </ButtonLink>
        </div>
        <p className={styles.description}>
          所属している家の名前やメンバー、ごはん商品・プリセットを管理できます。
        </p>
      </header>

      {households.length === 0 ? (
        <Surface className={styles.emptyState}>
          <ScaledIcon icon={HouseholdIcon} aria-hidden="true" size={32} />
          <p>所属している家がありません。</p>
          <p>
            ねこを登録するには家が必要です。「家を作成する」から家を作成してください。
          </p>
        </Surface>
      ) : (
        <ul className={styles.list}>
          {households.map(({ id, name, viewerRole, members, cats }) => (
            <li key={id}>
              <NavCard
                href={`/settings/households/${id}`}
                icon={HouseholdIcon}
                title={name}
                titleAs="h2"
                description={`メンバー${members.length}人・ねこ${cats.length}匹（あなたは${HOUSEHOLD_ROLE_LABEL[fromGraphqlEnum(viewerRole)]}）`}
              />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
