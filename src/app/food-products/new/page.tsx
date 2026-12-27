import { FoodProductIcon } from "@canshi/shared/ui/RecordIcons";
import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import type { Metadata } from "next";
import { Breadcrumb } from "@/components/ui";
import { requireUser } from "@/features/auth/presentation/session";
import {
  createFoodProductAction,
  updateFoodProductAction,
} from "@/features/food-products/presentation/actions";
import { FoodProductForm } from "@/features/food-products/presentation/FoodProductForm";
import styles from "@/features/food-products/presentation/FoodProductsPage.module.css";
import {
  foodProductsBreadcrumbItems,
  withHouseholdId,
} from "@/features/food-products/presentation/paths";
import { listHouseholdsForUser } from "@/features/households/infrastructure/queries";
import { findFilterHousehold } from "@/features/households/presentation/householdFilter";
import { resolveMediaLimits } from "@/features/media/domain/limits";
import { ReplaceNavigation } from "@/features/navigation/ReplaceNavigation";
import { Surface } from "@/features/shared/Surface";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ごはん商品を登録する",
};

type NewFoodProductPageProps = {
  // 商品一覧の家のまとまりや、ごはん記録の画面から来たときに、その家を最初から選んでおく。
  // このときパンくずと保存後の遷移先も、その家の商品一覧にする
  searchParams: Promise<{ householdId?: string | string[] }>;
};

export default async function NewFoodProductPage({
  searchParams,
}: NewFoodProductPageProps) {
  const { householdId } = await searchParams;
  const user = await requireUser();
  const households = await listHouseholdsForUser(user.id);
  // 所属していない家の ID が指定された場合は、先頭の家を選んでおく
  const filterHousehold = findFilterHousehold(households, householdId);
  const addHref = withHouseholdId("/food-products/add", filterHousehold);

  return (
    <main className={styles.main}>
      {/* 登録方法を選び直すときは今のページを履歴に残さない（保存・追加の後に戻ると、
          登録を始めた画面に戻るようにする） */}
      <ReplaceNavigation href={addHref}>
        <Breadcrumb
          items={[
            ...foodProductsBreadcrumbItems(filterHousehold),
            { label: "登録する", href: addHref, replace: true },
            { label: "手動で入力する" },
          ]}
        />
      </ReplaceNavigation>

      <h1>ごはん商品を登録する</h1>
      {households.length === 0 ? (
        <Surface className={styles.emptyState}>
          <ScaledIcon icon={FoodProductIcon} aria-hidden="true" size={32} />
          <p>所属している家がありません。</p>
          <p>
            ごはん商品を登録するには家が必要です。設定の「家の設定」から家を作成してください。
          </p>
        </Surface>
      ) : (
        <FoodProductForm
          action={createFoodProductAction}
          updateAction={updateFoodProductAction}
          households={households}
          defaultHouseholdId={filterHousehold?.id}
          mediaLimits={resolveMediaLimits()}
          submitLabel="登録する"
        />
      )}
    </main>
  );
}
