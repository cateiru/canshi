"use client";

import { useSyncExternalStore } from "react";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import {
  EMPTY_TOUR_PROGRESS,
  type TourCookieState,
  type TourProgress,
} from "../domain/tour";
import {
  encodeTourCookie,
  serializeTourCookie,
  TOUR_COOKIE_NAME,
} from "../domain/tourCookie";
import { TourProgressDocument, type TourProgressQuery } from "./tour.generated";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readTourCookie(): string | null {
  const prefix = `${TOUR_COOKIE_NAME}=`;
  const cookie = document.cookie
    .split("; ")
    .find((item) => item.startsWith(prefix));
  if (!cookie) {
    return null;
  }
  try {
    return decodeURIComponent(cookie.slice(prefix.length));
  } catch {
    return null;
  }
}

/** ガイドの Cookie の値（`parseTourCookie` で読む）。なければ null。書き換えると、使っている画面がすぐに変わる */
export function useTourCookie(): string | null {
  return useSyncExternalStore(subscribe, readTourCookie, () => null);
}

/** ガイドの Cookie が変わったかもしれないことを、使っている画面に知らせる */
export function notifyTourCookieChange() {
  for (const listener of listeners) {
    listener();
  }
}

/** ページを開いてから最後に書いた Cookie。同じ値を書き直したことも見分けられるよう、書くたびに新しい object にする */
let latestWrite: { cookie: string } | null = null;

/** ユーザーのガイドの状態を書く。null ならガイドをやめる */
export function writeTourState(userId: string, state: TourCookieState | null) {
  latestWrite = {
    cookie: serializeTourCookie(state && encodeTourCookie(userId, state)),
  };
  // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は、対応していないブラウザがある
  document.cookie = latestWrite.cookie;
  notifyTourCookieChange();
}

/**
 * サーバーがガイドの Cookie を付け直す前に呼ぶ。返した関数は、呼んでから書いた状態があれば、最後の状態
 * （やめたことも含む）を書き直す。付け直した Cookie は、頼んだときの状態のため
 */
export function keepTourWrites(): () => void {
  const writeBefore = latestWrite;
  return () => {
    if (latestWrite && latestWrite !== writeBefore) {
      // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は、対応していないブラウザがある
      document.cookie = latestWrite.cookie;
    }
  };
}

/** ユーザーが所属する家に、各ステップで登録するものがあるか */
export type TourRegistrations = {
  /** 案内する登録画面で最初から選んでおく家（ユーザーが最初に所属した家）。家がなければ null */
  householdId: string | null;
  progress: TourProgress;
};

/**
 * 各ステップの登録が済んでいるかを読む。登録すると、`cache.ts` の決まりで自動で読み直される。
 * 読んでいる途中と、読めなかったときは `registrations` が null
 */
export function useTourRegistrations(enabled: boolean): {
  registrations: TourRegistrations | null;
  isLoading: boolean;
} {
  const query = useGraphqlQuery(
    TourProgressDocument,
    {},
    { allowsGuest: true, enabled },
  );
  return {
    registrations:
      query.status === "success" ? toTourRegistrations(query.data) : null,
    isLoading: enabled && query.status === "loading",
  };
}

export function toTourRegistrations({
  households,
  cats,
}: TourProgressQuery): TourRegistrations {
  if (households.length === 0) {
    return { householdId: null, progress: EMPTY_TOUR_PROGRESS };
  }
  return {
    householdId: households[0].id,
    progress: {
      household: true,
      cat: cats.length > 0,
      food: households.some(({ foodProducts }) => foodProducts.length > 0),
      schedule: households.some(
        ({ feedingSchedules }) => feedingSchedules.length > 0,
      ),
      preset: households.some(
        ({ feedingPresets }) => feedingPresets.length > 0,
      ),
    },
  };
}
