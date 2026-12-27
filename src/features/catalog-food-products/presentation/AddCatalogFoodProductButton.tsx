"use client";

import { useState, useTransition } from "react";
import { TbPlus } from "react-icons/tb";
import { Button, DropdownMenu } from "@/components/ui";
import type { CatalogPackageSize } from "@/db/schema";
import type { SubmitRedirect } from "@/features/navigation/types";
import { useNavigateAfterSubmit } from "@/features/navigation/useNavigateAfterSubmit";

type AddCatalogFoodProductButtonProps = {
  /** 選んだ内容量で家に追加する。追加できたら、移動先を `redirectTo` で返す */
  onAdd: (packageSize: CatalogPackageSize) => Promise<SubmitRedirect>;
  productName: string;
  /**
   * 内容量の候補。2 つ以上あるときは追加するボタンのメニューで選ばせ、
   * 1 つだけのときはその内容量で追加する
   */
  packageSizes: { size: CatalogPackageSize; label: string }[];
};

/**
 * 共通のごはん商品を家に追加するボタン。内容量の候補が複数あるときはメニューを開き、
 * 選んだ内容量で追加する。検索ページを履歴に残さないよう、追加した後の移動は
 * ほかのフォームの保存後と同じにする（直前の履歴が移動先なら戻る）
 */
export function AddCatalogFoodProductButton({
  onAdd,
  productName,
  packageSizes,
}: AddCatalogFoodProductButtonProps) {
  const navigateAfterSubmit = useNavigateAfterSubmit();
  const [isPending, startTransition] = useTransition();
  // 追加した後の移動が終わるまでは追加中として扱い、二重に追加しないようにする
  const [isNavigating, setIsNavigating] = useState(false);
  const isBusy = isPending || isNavigating;

  const add = (index: number) => {
    startTransition(async () => {
      const { redirectTo } = await onAdd(packageSizes[index].size);
      if (redirectTo) {
        setIsNavigating(true);
        navigateAfterSubmit(redirectTo);
      }
    });
  };

  if (packageSizes.length > 1) {
    return (
      <DropdownMenu
        label={isBusy ? "追加中..." : "追加する"}
        aria-label={`${productName}を追加する`}
        variant="primary"
        leftIcon={TbPlus}
        isDisabled={isBusy}
        items={packageSizes.map(({ label }, index) => ({
          id: String(index),
          label,
        }))}
        onAction={(id) => add(Number(id))}
      />
    );
  }
  return (
    <form action={() => add(0)}>
      <Button
        type="submit"
        variant="primary"
        leftIcon={TbPlus}
        isDisabled={isBusy}
        aria-label={`${productName}を追加する`}
      >
        {isBusy ? "追加中..." : "追加する"}
      </Button>
    </form>
  );
}
