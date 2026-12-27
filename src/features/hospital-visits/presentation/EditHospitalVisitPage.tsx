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
  EditHospitalVisitPageDocument,
  UpdateHospitalVisitDocument,
} from "./hospitalVisits.generated";
import { saveHospitalVisit } from "./saveHospitalVisit";

/** 通院記録の編集 */
export function EditHospitalVisitPage({
  catId,
  hospitalVisitId,
}: {
  catId: string;
  hospitalVisitId: string;
}) {
  const query = useGraphqlQuery(
    EditHospitalVisitPageDocument,
    { catId, id: hospitalVisitId },
    { forEditing: true },
  );
  const updateHospitalVisit = useGraphqlMutation(UpdateHospitalVisitDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat, hospitalVisit } = query.data;
  // メモリーへ移した猫の記録は変えられない（一覧からも導線を出さない）
  if (!cat || !hospitalVisit || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の通院記録を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "通院記録", href: `/cats/${catId}/hospital-visits` },
          { label: "編集する" },
        ]}
      />

      <RecordPageHeading icon={HospitalIcon}>
        {cat.name}の通院記録を編集する
      </RecordPageHeading>
      <HospitalVisitForm
        catId={catId}
        symptomOptions={relatedRecordOptions(
          cat.symptoms,
          hospitalVisit.symptom,
          ({ symptomType }) => symptomType,
        )}
        action={(_state, formData) =>
          saveHospitalVisit(
            formData,
            async (input) =>
              (
                await updateHospitalVisit({
                  catId,
                  id: hospitalVisit.id,
                  input,
                })
              ).updateHospitalVisit,
          )
        }
        hospitalVisit={hospitalVisit}
        submitLabel="更新する"
      />
    </main>
  );
}
