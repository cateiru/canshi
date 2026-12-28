"use client";

import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { Breadcrumb, ButtonLink } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { CatForm } from "./CatForm";
import { CatIcon } from "./CatIcon";
import styles from "./CatsPage.module.css";
import { CreateCatDocument, NewCatPageDocument } from "./cats.generated";
import { saveNewCat } from "./saveCat";

/** 猫の登録 */
export function NewCatPage({
  householdId,
}: {
  /** 最初から選んでおく家。所属していない家なら、先頭の家を選んでおく */
  householdId?: string;
}) {
  const query = useGraphqlQuery(NewCatPageDocument, {});
  const createCat = useGraphqlMutation(CreateCatDocument);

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
          { label: "ねこ一覧", href: "/cats" },
          { label: "ねこを登録する" },
        ]}
      />

      <RecordPageHeading icon={CatIcon}>ねこを登録する</RecordPageHeading>
      {households.length === 0 ? (
        <Surface className={styles.emptyState}>
          <ScaledIcon icon={CatIcon} aria-hidden="true" size={32} />
          <p>所属している家がありません。</p>
          <p>ねこを登録するには家が必要です。先に家を作成してください。</p>
          <ButtonLink
            href="/settings/households/new?from=cats"
            variant="primary"
          >
            家を作成する
          </ButtonLink>
        </Surface>
      ) : (
        <>
          <p>名前や誕生日を登録して、毎日の記録をはじめましょう。</p>
          <CatForm
            action={(_state, formData) =>
              saveNewCat(
                formData,
                async (input) => (await createCat({ input })).createCat.cat.id,
              )
            }
            households={households}
            defaultHouseholdId={
              households.find(({ id }) => id === householdId)?.id
            }
            submitLabel="登録する"
          />
        </>
      )}
    </main>
  );
}
