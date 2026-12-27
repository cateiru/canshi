"use client";

import { BroomIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbPlus, TbStack2 } from "react-icons/tb";
import { Breadcrumb } from "@/components/ui";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import {
  submitGraphqlForm,
  useGraphqlMutation,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { CLEANING_TARGET_PRESETS } from "../domain/presets";
import { CleaningTargetForm } from "./CleaningTargetForm";
import { CleaningTargetPresetButton } from "./CleaningTargetPresetButton";
import {
  CreateCleaningTargetDocument,
  NewCleaningTargetPageDocument,
} from "./cleaningTargets.generated";
import styles from "./NewCleaningTargetPage.module.css";
import {
  saveCleaningTarget,
  toCleaningTargetInput,
} from "./saveCleaningTarget";

/** 掃除対象の追加 */
export function NewCleaningTargetPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(NewCleaningTargetPageDocument, { catId });
  const createCleaningTarget = useGraphqlMutation(CreateCleaningTargetDocument);

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { cat } = query.data;
  // メモリーへ移した猫には追加できない（一覧からも導線を出さない）
  if (!cat || isMemorialCat(cat)) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{`${cat.name}の掃除対象を追加する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "掃除記録", href: `/cats/${catId}/cleaning` },
          { label: "対象を追加する" },
        ]}
      />

      <RecordPageHeading icon={BroomIcon}>
        {cat.name}の掃除対象を追加する
      </RecordPageHeading>

      <Surface
        title="よく使う対象をワンタップで追加"
        titleSize="sm"
        icon={<ScaledIcon icon={TbStack2} aria-hidden="true" size={18} />}
        gap="sm"
      >
        <div className={styles.presets}>
          {CLEANING_TARGET_PRESETS.map((preset) => (
            <CleaningTargetPresetButton
              key={preset.name}
              action={() =>
                submitGraphqlForm(
                  () =>
                    createCleaningTarget({
                      catId,
                      input: toCleaningTargetInput({
                        ...preset,
                        isActive: true,
                        notifyTime: null,
                      }),
                    }),
                  `/cats/${catId}/cleaning`,
                )
              }
              label={`${preset.name}を追加する`}
            />
          ))}
        </div>
      </Surface>

      <Surface
        title="対象を作成する"
        titleSize="sm"
        icon={<ScaledIcon icon={TbPlus} aria-hidden="true" size={18} />}
        gap="sm"
      >
        <CleaningTargetForm
          action={(_state, formData) =>
            saveCleaningTarget(catId, formData, (input) =>
              createCleaningTarget({ catId, input }),
            )
          }
          submitLabel="追加する"
        />
      </Surface>
    </main>
  );
}
