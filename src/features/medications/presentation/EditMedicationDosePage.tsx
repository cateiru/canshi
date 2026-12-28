"use client";

import { MedicationIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { MedicationDoseForm } from "./MedicationDoseForm";
import styles from "./MedicationDosesPage.module.css";
import {
  EditMedicationDosePageDocument,
  UpdateMedicationDoseDocument,
} from "./medicationDoses.generated";
import { medicationDosesPath, saveMedicationDose } from "./saveMedicationDose";

/** 投薬実績の編集 */
export function EditMedicationDosePage({
  catId,
  medicationId,
  doseId,
}: {
  catId: string;
  medicationId: string;
  doseId: string;
}) {
  const query = useGraphqlQuery(
    EditMedicationDosePageDocument,
    { catId, medicationId, id: doseId },
    { forEditing: true },
  );
  const updateMedicationDose = useGraphqlMutation(UpdateMedicationDoseDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, medication, medicationDose } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (
    !cat ||
    !medication ||
    medicationDose?.medicationId !== medicationId ||
    isMemorialCat(cat)
  ) {
    notFound();
  }
  const basePath = medicationDosesPath(catId, medicationId);

  return (
    <main className={styles.main}>
      <PageTitle>{`${medication.name}の投薬実績を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "服薬予定", href: `/cats/${catId}/medications` },
          { label: "投薬実績", href: basePath },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={MedicationIcon}>
        {medication.name}の投薬実績を編集する
      </RecordPageHeading>
      <MedicationDoseForm
        action={(_state, formData) =>
          saveMedicationDose(basePath, formData, (input) =>
            updateMedicationDose({ catId, id: medicationDose.id, input }),
          )
        }
        medicationDose={medicationDose}
        submitLabel="更新する"
      />
    </main>
  );
}
