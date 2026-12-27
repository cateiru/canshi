"use client";

import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import {
  effectiveTourPosition,
  TOUR_WELCOME,
  TOUR_WELCOME_INVITED,
} from "../domain/tour";
import { parseTourCookie } from "../domain/tourCookie";
import { TourGuide } from "./TourGuide";
import { useTourCookie, useTourRegistrations } from "./tourState";
import { InvitedWelcomeModal, WelcomeModal } from "./WelcomeModal";

/**
 * はじめてログインした直後はウェルカムモーダルを、ガイドの途中のときははじめてガイドのパネルを出す
 * （レイアウトに置く）。招待 URL から新しく登録したときは、お礼だけのウェルカムモーダルを出す
 */
export function TourGuideLoader() {
  const { viewer, isLoading: isLoadingViewer } = useViewer();
  const cookie = useTourCookie();
  const state = viewer && parseTourCookie(cookie, viewer.id);
  // パネルを早く出すため、ガイドの Cookie があれば、誰のものかを確かめ終わるのを待たずに読む
  const { registrations, isLoading } = useTourRegistrations(
    cookie !== null && (isLoadingViewer || state !== null),
  );

  if (!viewer || !state) {
    return null;
  }
  if (state === TOUR_WELCOME) {
    return <WelcomeModal userId={viewer.id} />;
  }
  if (state === TOUR_WELCOME_INVITED) {
    return <InvitedWelcomeModal userId={viewer.id} />;
  }
  if (!registrations) {
    return isLoading ? <span aria-busy="true" /> : null;
  }
  const { householdId, progress } = registrations;
  return (
    <TourGuide
      userId={viewer.id}
      view={{
        position: effectiveTourPosition(state, progress),
        householdId,
        progress,
      }}
    />
  );
}
