"use client";

import { ScaledIcon } from "@canshi/shared/ui/ScaledIcon";
import { TbFlag } from "react-icons/tb";
import { Button } from "@/components/ui";
import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import { useRouter } from "@/features/navigation/router";
import { Surface } from "@/features/shared/Surface";
import {
  isTourComplete,
  resumeTourPosition,
  tourStepHref,
} from "../domain/tour";
import styles from "./TourStartCard.module.css";
import { useTourRegistrations, writeTourState } from "./tourState";

/**
 * はじめてガイドをはじめる（再開する）カード。ヘルプの一覧に置く。
 * ヘルプはログインしていなくても見られるが、ガイドは登録画面を案内するため、ログイン中だけ出す。
 * すべてのステップの登録が済んだら、案内することがないため出さない
 */
export function TourStartCard() {
  const router = useRouter();
  const { viewer } = useViewer();
  const { registrations, isLoading } = useTourRegistrations(viewer != null);
  if (!viewer || !registrations) {
    return isLoading ? <span aria-busy="true" /> : null;
  }
  const { householdId, progress } = registrations;
  if (isTourComplete(progress)) {
    return null;
  }

  // まだ登録していない最初のステップから案内し、その登録画面へ移る
  const start = () => {
    const step = resumeTourPosition(progress);
    writeTourState(viewer.id, step);
    router.push(tourStepHref(step, householdId));
  };

  return (
    <Surface
      title="はじめてガイド"
      titleId="tour-start-heading"
      icon={<ScaledIcon icon={TbFlag} aria-hidden="true" size={20} />}
      gap="sm"
    >
      <p>
        家の作成から、ねこ・ごはん・ごはんの時間とプリセットの登録までを、順番にご案内します。
        途中でやめても、ここからいつでも続きを再開できます。
      </p>
      <div className={styles.actions}>
        <Button variant="primary" onPress={start}>
          ガイドをはじめる
        </Button>
      </div>
    </Surface>
  );
}
