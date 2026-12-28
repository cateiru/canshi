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
  CreateMedicationDocument,
  NewMedicationPageDocument,
  UpdateMedicationDocument,
} from "./medications.generated";
import { saveMedication } from "./saveMedication";

/** 服薬予定の追加 */
export function NewMedicationPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewMedicationPageDocument, { catId });
  const createMedication = useGraphqlMutation(CreateMedicationDocument);
  // 記録は保存できて写真だけ失敗したとき、送り直しで二重に作らないために使う
  const updateMedication = useGraphqlMutation(UpdateMedicationDocument);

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
      <PageTitle>{`${cat.name}の服薬予定を登録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "服薬予定", href: `/cats/${catId}/medications` },
          { label: "登録する" },
        ]}
      />

      <RecordPageHeading icon={MedicationIcon}>
        {cat.name}の服薬予定を登録する
      </RecordPageHeading>
      <MedicationForm
        catId={catId}
        symptomOptions={relatedRecordOptions(
          cat.symptoms,
          null,
          ({ symptomType }) => symptomType,
        )}
        hospitalVisitOptions={relatedRecordOptions(
          cat.hospitalVisits,
          null,
          hospitalVisitOptionLabel,
        )}
        action={(_state, formData) =>
          saveMedication(
            formData,
            async (input) =>
              (await createMedication({ catId, input })).createMedication,
          )
        }
        updateAction={(id, _state, formData) =>
          saveMedication(
            formData,
            async (input) =>
              (await updateMedication({ catId, id, input })).updateMedication,
          )
        }
        submitLabel="登録する"
      />
    </main>
  );
}
