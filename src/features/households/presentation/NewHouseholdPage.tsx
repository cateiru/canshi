"use client";

import { HouseholdIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { HouseholdCreateForm } from "./HouseholdCreateForm";
import { CreateHouseholdDocument } from "./households.generated";
import styles from "./NewHouseholdPage.module.css";
import {
  type CreateHouseholdDestination,
  saveNewHousehold,
} from "./saveHousehold";

/** 家の作成 */
export function NewHouseholdPage({
  destination,
}: {
  destination: CreateHouseholdDestination;
}) {
  const createHousehold = useGraphqlMutation(CreateHouseholdDocument);

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "家の設定", href: "/settings/households" },
          { label: "家を作成する" },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={HouseholdIcon}>家を作成する</RecordPageHeading>
        <p className={styles.description}>
          作成すると、あなたがその家のオーナーになります。家族は、家の設定から発行する招待
          URL で家に招待できます。
        </p>
      </header>

      <Surface gap="md">
        <HouseholdCreateForm
          action={(_state, formData) =>
            saveNewHousehold(
              destination,
              formData,
              async (input) =>
                (await createHousehold({ input })).createHousehold.household.id,
            )
          }
        />
      </Surface>
    </main>
  );
}
