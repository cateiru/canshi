import { TOUR_WELCOME } from "../domain/tour";
import { TourGuide } from "./TourGuide";
import { getPendingWelcome, getTourView } from "./tourState";
import { InvitedWelcomeModal, WelcomeModal } from "./WelcomeModal";

/**
 * はじめてログインした直後はウェルカムモーダルを、ガイドの途中のときははじめてガイドのパネルを出す
 * （レイアウトに置く）。招待 URL から新しく登録したときは、お礼だけのウェルカムモーダルを出す
 */
export async function TourGuideLoader() {
  const welcome = await getPendingWelcome();
  if (welcome) {
    return welcome === TOUR_WELCOME ? (
      <WelcomeModal />
    ) : (
      <InvitedWelcomeModal />
    );
  }
  const view = await getTourView();
  return view ? <TourGuide view={view} /> : null;
}
