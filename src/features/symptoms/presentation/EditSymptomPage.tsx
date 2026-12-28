"use client";

import { SymptomIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { relatedRecordOptions } from "@/features/graphql/presentation/client/relatedRecords";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { hospitalVisitOptionLabel } from "@/features/hospital-visits/domain/labels";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { SymptomForm } from "./SymptomForm";
import styles from "./SymptomsPage.module.css";
import { saveSymptom } from "./saveSymptom";
import {
  EditSymptomPageDocument,
  UpdateSymptomDocument,
} from "./symptoms.generated";

/** 症状記録の編集 */
export function EditSymptomPage({
  catId,
  symptomId,
}: {
  catId: string;
  symptomId: string;
}) {
  const query = useGraphqlQuery(
    EditSymptomPageDocument,
    { catId, id: symptomId },
    { forEditing: true },
  );
  const updateSymptom = useGraphqlMutation(UpdateSymptomDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, symptom } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !symptom || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の症状記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "症状記録", href: `/cats/${catId}/symptoms` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={SymptomIcon}>
        {cat.name}の症状記録を編集する
      </RecordPageHeading>
      <SymptomForm
        catId={catId}
        hospitalVisitOptions={relatedRecordOptions(
          cat.hospitalVisits,
          symptom.hospitalVisit,
          hospitalVisitOptionLabel,
        )}
        action={(_state, formData) =>
          saveSymptom(
            formData,
            async (input) =>
              (await updateSymptom({ catId, id: symptom.id, input }))
                .updateSymptom,
          )
        }
        symptom={symptom}
        submitLabel="更新する"
      />
    </main>
  );
}
