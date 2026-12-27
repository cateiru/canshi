"use client";

import { useEffect } from "react";

/** 処理中の出力の状態を確かめる間隔（ミリ秒） */
export const RECORD_EXPORT_POLLING_INTERVAL_MS = 1000;

type RecordExportPollingProps = {
  /** 出力の一覧を読み直す。失敗しても投げない */
  reload: () => Promise<void>;
};

/**
 * 出力のページで、家に処理中の出力がある間だけ置く。1 秒ごとに一覧を読み直す。
 * 前の読み直しが終わるのを待ってから次を予約し、重ならないようにする
 */
export function RecordExportPolling({ reload }: RecordExportPollingProps) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const check = async () => {
      await reload();
      if (!stopped) {
        timer = setTimeout(check, RECORD_EXPORT_POLLING_INTERVAL_MS);
      }
    };

    timer = setTimeout(check, RECORD_EXPORT_POLLING_INTERVAL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [reload]);

  return null;
}
