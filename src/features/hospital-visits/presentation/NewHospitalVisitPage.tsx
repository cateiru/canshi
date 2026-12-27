"use client";

import { HospitalIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { relatedRecordOptions } from "@/features/graphql/presentation/client/relatedRecords";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { HospitalVisitForm } from "./HospitalVisitForm";
import styles from "./HospitalVisitsPage.module.css";
import {
  CreateHospitalVisitDocument,
  NewHospitalVisitPageDocument,
  UpdateHospitalVisitDocument,
} from "./hospitalVisits.generated";
import { saveHospitalVisit } from "./saveHospitalVisit";

/** 通院記録の追加 */
export function NewHospitalVisitPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewHospitalVisitPageDocument, { catId });
  const createHospitalVisit = useGraphqlMutation(CreateHospitalVisitDocument);
  // 記録は保存できて写真だけ失敗したとき、送り直しで二重に作らないために使う
  const updateHospitalVisit = useGraphqlMutation(UpdateHospitalVisitDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat } = query.data;
  // メモリーへ移した猫には追加できない（猫のページからも導線を出さない）
  if (!cat || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の通院を記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "通院記録", href: `/cats/${catId}/hospital-visits` },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={HospitalIcon}>
        {cat.name}の通院を記録する
      </RecordPageHeading>
      <HospitalVisitForm
        catId={catId}
        symptomOptions={relatedRecordOptions(
          cat.symptoms,
          null,
          ({ symptomType }) => symptomType,
        )}
        householdId={cat.household.id}
        action={(_state, formData) =>
          saveHospitalVisit(
            formData,
            async (input, linkExpenseRecordId) =>
              (
                await createHospitalVisit({
                  catId,
                  input: { ...input, linkExpenseRecordId },
                })
              ).createHospitalVisit,
          )
        }
        updateAction={(id, _state, formData) =>
          saveHospitalVisit(
            formData,
            async (input) =>
              (await updateHospitalVisit({ catId, id, input }))
                .updateHospitalVisit,
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
