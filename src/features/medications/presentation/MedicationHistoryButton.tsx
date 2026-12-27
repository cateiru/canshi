"use client";

import { useTransition } from "react";
import { TbArchive, TbArrowBackUp } from "react-icons/tb";
import { Button } from "@/components/ui";

const BUTTON_CONTENT = {
  archive: { label: "服薬歴に移す", icon: TbArchive },
  unarchive: { label: "服薬予定に戻す", icon: TbArrowBackUp },
} as const;

type MedicationHistoryButtonProps = {
  /** 服薬歴へ移す・服薬予定に戻す処理。終わるまで、ボタンを押せなくする */
  action: () => Promise<unknown>;
  kind: keyof typeof BUTTON_CONTENT;
};

/** 服薬予定を服薬歴に移す、または服薬予定に戻すボタン */
export function MedicationHistoryButton({
  action,
  kind,
}: MedicationHistoryButtonProps) {
  const [isPending, startTransition] = useTransition();
  const { label, icon } = BUTTON_CONTENT[kind];

  return (
    <Button
      variant="secondary"
      leftIcon={icon}
      isDisabled={isPending}
      onPress={() => {
        startTransition(async () => {
          await action();
        });
      }}
    >
      {label}
    </Button>
  );
}
