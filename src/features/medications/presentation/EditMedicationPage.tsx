"use client";

import { MedicationIcon } from "@canshi/shared/ui/RecordIcons";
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
import { MedicationForm } from "./MedicationForm";
import styles from "./MedicationsPage.module.css";
import {
  EditMedicationPageDocument,
  UpdateMedicationDocument,
} from "./medications.generated";
import { saveMedication } from "./saveMedication";

/** 服薬予定の編集 */
export function EditMedicationPage({
  catId,
  medicationId,
}: {
  catId: string;
  medicationId: string;
}) {
  const query = useGraphqlQuery(
    EditMedicationPageDocument,
    { catId, id: medicationId },
    { forEditing: true },
  );
  const updateMedication = useGraphqlMutation(UpdateMedicationDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, medication } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !medication || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の服薬予定を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "服薬予定", href: `/cats/${catId}/medications` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={MedicationIcon}>
        {cat.name}の服薬予定を編集する
      </RecordPageHeading>
      <MedicationForm
        catId={catId}
        symptomOptions={relatedRecordOptions(
          cat.symptoms,
          medication.symptom,
          ({ symptomType }) => symptomType,
        )}
        hospitalVisitOptions={relatedRecordOptions(
          cat.hospitalVisits,
          medication.hospitalVisit,
          hospitalVisitOptionLabel,
        )}
        action={(_state, formData) =>
          saveMedication(
            formData,
            async (input) =>
              (await updateMedication({ catId, id: medication.id, input }))
                .updateMedication,
          )
        }
        medication={medication}
        submitLabel="更新する"
      />
    </main>
  );
}
