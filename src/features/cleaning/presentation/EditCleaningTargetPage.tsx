"use client";

import { BroomIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlDeleteAndLeave } from "@/features/graphql/presentation/client/useGraphqlDelete";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { DeleteRecordButton } from "@/features/shared/DeleteRecordButton";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { CleaningTargetForm } from "./CleaningTargetForm";
import {
  DeleteCleaningTargetDocument,
  EditCleaningTargetPageDocument,
  UpdateCleaningTargetDocument,
} from "./cleaningTargets.generated";
import styles from "./EditCleaningTargetPage.module.css";
import { saveCleaningTarget } from "./saveCleaningTarget";

/** 掃除対象の編集 */
export function EditCleaningTargetPage({
  catId,
  targetId,
}: {
  catId: string;
  targetId: string;
}) {
  const query = useGraphqlQuery(
    EditCleaningTargetPageDocument,
    { catId, id: targetId },
    { forEditing: true },
  );
  const updateCleaningTarget = useGraphqlMutation(UpdateCleaningTargetDocument);
  const deleteCleaningTarget = useGraphqlDeleteAndLeave(
    DeleteCleaningTargetDocument,
    `/cats/${catId}/cleaning`,
  );

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, cleaningTarget } = query.data;
  // メモリーへ移した猫のものは変えられない（一覧からも導線を出さない）
  if (!cat || !cleaningTarget || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cleaningTarget.name}を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "掃除記録", href: `/cats/${catId}/cleaning` },
          { label: "対象を編集する" },
        ]}
      />

      <RecordPageHeading icon={BroomIcon}>
        {cleaningTarget.name}を編集する
      </RecordPageHeading>
      <CleaningTargetForm
        action={(_state, formData) =>
          saveCleaningTarget(catId, formData, (input) =>
            updateCleaningTarget({ catId, id: cleaningTarget.id, input }),
          )
        }
        cleaningTarget={cleaningTarget}
        submitLabel="更新する"
      />

      <div className={styles.dangerZone}>
        <DeleteRecordButton
          action={() => deleteCleaningTarget({ catId, id: cleaningTarget.id })}
          title="掃除対象の削除"
          description="この掃除対象を削除しますか？紐づく実施記録もすべて削除されます。この操作は取り消せません。"
        />
      </div>
    </main>
  );
}
