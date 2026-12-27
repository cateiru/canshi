"use client";

import { useState } from "react";
import { TbBell } from "react-icons/tb";
import { Breadcrumb, ButtonLink } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlDeleteAndLeave } from "@/features/graphql/presentation/client/useGraphqlDelete";
import {
  toGraphqlFormErrors,
  useGraphqlMutation,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { getNaiveUtcNow, splitDateTimeUtc } from "@/features/shared/datetime";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { formatMemorialDate } from "../domain/memorial";
import { CatForm } from "./CatForm";
import { CatIcon } from "./CatIcon";
import styles from "./CatsPage.module.css";
import {
  type CatProfileFieldsFragment,
  DeleteCatDocument,
  EditCatPageDocument,
  MemorializeCatDocument,
  RestoreCatFromMemorialDocument,
  UpdateCatDocument,
} from "./cats.generated";
import { toCatView } from "./catView";
import { DeleteCatButton } from "./DeleteCatButton";
import {
  MemorializeCatButton,
  RestoreCatFromMemorialButton,
} from "./MemorialActions";
import { MemorialNotice } from "./MemorialNotice";
import { saveCatProfile, saveMemorial } from "./saveCat";

/** 猫の編集。プロフィールの変更のほか、メモリーへ移す・戻す操作と、削除を置く */
export function EditCatPage({ catId }: { catId: string }) {
  const query = useGraphqlQuery(
    EditCatPageDocument,
    { id: catId },
    { forEditing: true },
  );
  const updateCat = useGraphqlMutation(UpdateCatDocument);
  const memorializeCat = useGraphqlMutation(MemorializeCatDocument);
  const restoreCat = useGraphqlMutation(RestoreCatFromMemorialDocument);
  const deleteCat = useGraphqlDeleteAndLeave(DeleteCatDocument, "/cats");
  // メモリーから戻した後は、読み直さずに、書き込みの応答の猫でプロフィールの入力欄を出す
  const [restored, setRestored] = useState<CatProfileFieldsFragment>();

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const source = restored ?? query.data.cat;
  if (!source) {
    notFound();
  }
  const cat = toCatView(source);

  const heading = (
    <RecordPageHeading icon={CatIcon}>{cat.name}を編集する</RecordPageHeading>
  );
  const header = (
    <>
      <PageTitle>{`${cat.name}を編集する`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${cat.id}` },
          { label: "編集する" },
        ]}
      />
    </>
  );
  const deleteSection = (
    <Surface title="ねこの削除" titleId="cat-delete-heading" gap="md">
      <p>ねこを削除すると、このねこの記録と写真もすべて削除されます。</p>
      <div>
        <DeleteCatButton
          action={() => deleteCat({ id: cat.id })}
          catName={cat.name}
        />
      </div>
    </Surface>
  );

  // メモリーへ移した猫は、プロフィールを変えられない。メモリーから戻す操作と削除だけを置く
  if (cat.memorialDate) {
    return (
      <main className={styles.main}>
        {header}
        {heading}
        <MemorialNotice>
          <p>
            {formatMemorialDate(cat.memorialDate)}
            にメモリーに移しました。メモリーに移したねこのプロフィールや通知の設定は変更できません。
          </p>
          <p>変更したいときは、メモリーから戻してください。</p>
        </MemorialNotice>
        <div>
          <RestoreCatFromMemorialButton
            action={async () => {
              try {
                const result = await restoreCat({ id: cat.id });
                setRestored(result.restoreCatFromMemorial.cat);
                return {};
              } catch (error) {
                return { error: toGraphqlFormErrors(error).formError };
              }
            }}
            catName={cat.name}
          />
        </div>

        {deleteSection}
      </main>
    );
  }

  return (
    <main className={styles.main}>
      {header}

      <div className={styles.header}>
        {heading}
        <ButtonLink
          href={`/cats/${cat.id}/notification-settings`}
          variant="secondary"
          leftIcon={TbBell}
        >
          通知設定
        </ButtonLink>
      </div>
      <p>プロフィールや記念日を変更できます。</p>
      <CatForm
        action={(_state, formData) =>
          saveCatProfile(
            cat.id,
            formData,
            async (input) => (await updateCat({ id: cat.id, input })).updateCat,
          )
        }
        cat={cat}
        submitLabel="更新する"
      />

      <Surface title="メモリー" gap="md">
        <p>
          旅立ったねこを、これまでの記録とともに思い出として残せます。メモリーへ移すと、記録の追加やお知らせが止まります。
        </p>
        <div>
          <MemorializeCatButton
            action={(_state, formData) =>
              saveMemorial(cat, formData, (memorialDate) =>
                memorializeCat({ id: cat.id, memorialDate }),
              )
            }
            catName={cat.name}
            today={splitDateTimeUtc(getNaiveUtcNow()).date}
          />
        </div>
      </Surface>

      {deleteSection}
    </main>
  );
}
