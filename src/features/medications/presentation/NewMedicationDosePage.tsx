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
  CreateMedicationDoseDocument,
  NewMedicationDosePageDocument,
} from "./medicationDoses.generated";
import { medicationDosesPath, saveMedicationDose } from "./saveMedicationDose";

/** 投薬実績の追加 */
export function NewMedicationDosePage({
  catId,
  medicationId,
}: {
  catId: string;
  medicationId: string;
}) {
  const query = useGraphqlQuery(NewMedicationDosePageDocument, {
    catId,
    medicationId,
  });
  const createMedicationDose = useGraphqlMutation(CreateMedicationDoseDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, medication } = query.data;
  // メモリーへ移した猫には追加できない（猫のページからも導線を出さない）
  if (!cat || !medication || isMemorialCat(cat)) {
    notFound();
  }
  const basePath = medicationDosesPath(catId, medicationId);

  return (
    <main className={styles.main}>
      <PageTitle>{`${medication.name}の投薬実績を記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "服薬予定", href: `/cats/${catId}/medications` },
          { label: "投薬実績", href: basePath },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={MedicationIcon}>
        {medication.name}の投薬実績を記録する
      </RecordPageHeading>
      <MedicationDoseForm
        action={(_state, formData) =>
          saveMedicationDose(basePath, formData, (input) =>
            createMedicationDose({ catId, input: { ...input, medicationId } }),
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
