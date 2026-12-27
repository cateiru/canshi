"use client";

import { useEffect } from "react";
import {
  currentLocation,
  nextTrackedEntry,
  readPendingNavigation,
  readTrackedEntry,
  toPathname,
  writePendingNavigation,
  writeTrackedEntry,
} from "./history";
import {
  useIsPopNavigation,
  usePathname,
  useRouter,
  useSearchParams,
} from "./router";

type Router = ReturnType<typeof useRouter>;

/**
 * このドキュメントで着いたときの処理を一度でも行ったか。
 * トラッカーが再マウントされても初回読み込みと誤認しないよう、モジュールスコープで持つ
 */
let documentHandled = false;

/** テスト用: 新しいドキュメントを読み込んだ状態に戻す */
export function resetDocumentHandledForTest() {
  documentHandled = false;
}

/** ページの読み込み自体の種類（通常の遷移・再読み込み・戻る/進む）。取得できなければ `undefined` */
function documentNavigationType(): NavigationTimingType | undefined {
  const [entry] = performance.getEntriesByType("navigation") as
    | PerformanceNavigationTiming[]
    | [];
  return entry?.type;
}

/** 遷移先が search を指定していて、今の位置の search と違うか */
function needsSearchReplace(href: string, location: string): boolean {
  const target = new URL(href, "http://localhost");
  const current = new URL(location, "http://localhost");
  return target.search !== "" && target.search !== current.search;
}

/**
 * 今の位置に着いたときの処理。追跡状態を更新し、送信後の遷移で予約した処理を実行する。
 * @param popped 戻る・進むで着いたか
 * @param newDocument 再読み込みや戻る・進む以外で新しいドキュメントを読み込んで着いたか
 * @param restored 別のドキュメントから戻り、ブラウザの bfcache から復元されたか
 */
function handleArrival(
  router: Router,
  {
    popped,
    newDocument = false,
    restored = false,
  }: { popped: boolean; newDocument?: boolean; restored?: boolean },
) {
  const location = currentLocation();
  const pending = readPendingNavigation();
  const arrived =
    pending !== null && toPathname(pending.href) === toPathname(location);
  if (pending !== null) {
    writePendingNavigation(null);
  }

  writeTrackedEntry(
    nextTrackedEntry(readTrackedEntry(), location, {
      replaced: pending?.type === "replace" && arrived,
      popped,
      newDocument,
    }),
  );

  // 戻る・進む以外で着いた場合、戻る遷移の予約は古いものなので捨てる
  if (pending?.type !== "back" || !popped) {
    return;
  }
  if (arrived && !needsSearchReplace(pending.href, location)) {
    // 画面は、表示し直すときに自分でデータを読み直す。bfcache から復元されたときは表示し直されず、
    // 送信する前に読んだデータのままなので、ページごと読み直す
    if (restored) {
      window.location.reload();
    }
  } else {
    // 追跡がずれて想定と違うページに戻ってしまった場合や、遷移先が表示条件（search）を
    // 指定していて戻った先と違う場合（保存した支出の月を表示するなど）は、本来の遷移先に置き換える
    writePendingNavigation({ type: "replace", href: pending.href });
    router.replace(pending.href);
  }
}

/**
 * アプリ内の遷移を追跡し、フォーム送信後に「直前の履歴エントリに戻る」か判断できるようにする
 */
export function NavigationTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const isPop = useIsPopNavigation();

  useEffect(() => {
    // 別のドキュメントへ戻ってブラウザの bfcache から復元された場合は、
    // ページが描画し直されず位置の変化も検知できないため、ここで着いたときの処理を行う
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        handleArrival(router, { popped: true, restored: true });
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [router]);

  // search だけが変わる遷移（月の切り替えなど）でも戻る・進むの判定をやり直すため、searchParams にも依存する
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname と searchParams は位置が変わったことを検知するためだけに使う
  useEffect(() => {
    // 初回は、ページの読み込みの種類で判断する。外部サイトを経由してリンクやブックマークで
    // 開いた場合、sessionStorage の記録は外部サイトより前のものなので直前のエントリとして使えない。
    // 記録との連続性を確認できるのは、同じエントリを読み直す再読み込みと戻る・進むだけ
    const initial = !documentHandled;
    documentHandled = true;
    const type = initial ? documentNavigationType() : undefined;
    handleArrival(router, {
      popped: initial ? type === "back_forward" : isPop,
      newDocument: initial && type !== "reload" && type !== "back_forward",
    });
  }, [pathname, searchParams, isPop, router]);

  return null;
}
