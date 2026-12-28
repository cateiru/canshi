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
  CreateSymptomDocument,
  NewSymptomPageDocument,
  UpdateSymptomDocument,
} from "./symptoms.generated";

/** 症状記録の追加 */
export function NewSymptomPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewSymptomPageDocument, { catId });
  const createSymptom = useGraphqlMutation(CreateSymptomDocument);
  // 記録は保存できて写真だけ失敗したとき、送り直しで二重に作らないために使う
  const updateSymptom = useGraphqlMutation(UpdateSymptomDocument);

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
      <PageTitle>{`${cat.name}の症状を記録する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "症状記録", href: `/cats/${catId}/symptoms` },
          { label: "記録する" },
        ]}
      />

      <RecordPageHeading icon={SymptomIcon}>
        {cat.name}の症状を記録する
      </RecordPageHeading>
      <SymptomForm
        catId={catId}
        hospitalVisitOptions={relatedRecordOptions(
          cat.hospitalVisits,
          null,
          hospitalVisitOptionLabel,
        )}
        action={(_state, formData) =>
          saveSymptom(
            formData,
            async (input) =>
              (await createSymptom({ catId, input })).createSymptom,
          )
        }
        updateAction={(id, _state, formData) =>
          saveSymptom(
            formData,
            async (input) =>
              (await updateSymptom({ catId, id, input })).updateSymptom,
          )
        }
        submitLabel="記録する"
      />
    </main>
  );
}
