"use client";

import { type ReactNode, useEffect, useLayoutEffect, useState } from "react";
import {
  Disclosure as AriaDisclosure,
  Button,
  DisclosurePanel,
  Heading,
} from "react-aria-components";
import { TbTriangleFilled } from "react-icons/tb";
import { ScaledIcon } from "../ScaledIcon/ScaledIcon";
import styles from "./Collapsible.module.css";

export type CollapsibleProps = {
  title: string;
  /**
   * 開閉状態を localStorage に保存するときのキー。
   * 省略すると保存せず、ページを開くたびに defaultExpanded の状態で表示する
   */
  storageKey?: string;
  defaultExpanded?: boolean;
  /**
   * storageKey の開閉状態を読むまで、開いた状態を見えないように描いておく。
   * 保存した状態はブラウザでしか読めないため、読む前の開閉で描いた中身が見えたまま
   * 動かないようにする。開いたまま保存したまとまりは、読み込み後に下の内容を押し下げない
   */
  reserveExpandedSpace?: boolean;
  /** 見出しの階層。ページ内の位置に合わせて指定する */
  headingLevel?: 2 | 3 | 4;
  /** 見出しの横に添える補足（件数・状態など）。押せる要素は入れない */
  titleAside?: ReactNode;
  /**
   * 見出しの右端に置く操作（設定ページへのリンクなど）。
   * 開閉ボタンの外に描画するため、押しても開閉しない
   */
  headerActions?: ReactNode;
  /**
   * 開いた状態で表示したとき（保存した状態を読んで開いたときを含む）に呼ぶ。
   * 開くまで要らないデータを、開いてから読むのに使う
   */
  onOpen?: () => void;
  className?: string;
  children: ReactNode;
};

/** 見出しを押して開閉できるまとまり */
export function Collapsible({
  title,
  storageKey,
  defaultExpanded = true,
  reserveExpandedSpace = false,
  headingLevel = 2,
  titleAside,
  headerActions,
  onOpen,
  className,
  children,
}: CollapsibleProps) {
  const isReserving = Boolean(storageKey) && reserveExpandedSpace;
  const [isExpanded, setIsExpanded] = useState(
    isReserving ? true : defaultExpanded,
  );
  const [isRestoring, setIsRestoring] = useState(isReserving);

  useEffect(() => {
    if (!storageKey || isReserving) {
      return;
    }
    const stored = readStoredExpanded(storageKey);
    if (stored !== null) {
      setIsExpanded(stored);
    }
  }, [storageKey, isReserving]);

  // 空白にしている間は、描画前に保存した状態へ切り替える。見えるようにするのは次のフレームにし、
  // 開いた状態から閉じた状態へ切り替えたときの矢印の回転が見えないようにする
  useLayoutEffect(() => {
    if (!storageKey || !isReserving) {
      return;
    }
    setIsExpanded(readStoredExpanded(storageKey) ?? defaultExpanded);
    const frame = window.requestAnimationFrame(() => setIsRestoring(false));
    return () => window.cancelAnimationFrame(frame);
  }, [storageKey, isReserving, defaultExpanded]);

  // 保存した状態を読むまでは、閉じていても開いた状態で描いているため数えない
  const isOpen = isExpanded && !isRestoring;
  useEffect(() => {
    if (isOpen) {
      onOpen?.();
    }
  }, [isOpen, onOpen]);

  const handleExpandedChange = (expanded: boolean) => {
    setIsExpanded(expanded);
    if (!storageKey) {
      return;
    }
    try {
      window.localStorage.setItem(storageKey, String(expanded));
    } catch {
      // localStorage が使えない環境では状態を保持できないが、表示自体は継続する
    }
  };

  const classes = [styles.container, className].filter(Boolean).join(" ");

  return (
    <AriaDisclosure
      isExpanded={isExpanded}
      onExpandedChange={handleExpandedChange}
      className={classes}
      data-restoring={isRestoring || undefined}
    >
      <div className={styles.header}>
        <Heading level={headingLevel} className={styles.heading}>
          <Button slot="trigger" className={styles.trigger}>
            <ScaledIcon
              icon={TbTriangleFilled}
              aria-hidden="true"
              size={12}
              className={styles.caret}
            />
            <span className={styles.title}>{title}</span>
            {titleAside ? (
              <span className={styles.titleAside}>{titleAside}</span>
            ) : null}
          </Button>
        </Heading>
        {headerActions ? (
          <div className={styles.headerActions}>{headerActions}</div>
        ) : null}
      </div>
      <DisclosurePanel>
        {/* Disclosure は aria-busy を DOM に渡さないため、中身の要素に付ける */}
        <div className={styles.panelInner} aria-busy={isRestoring || undefined}>
          {children}
        </div>
      </DisclosurePanel>
    </AriaDisclosure>
  );
}

/** 保存した開閉状態。保存がない、または localStorage が使えないときは null */
function readStoredExpanded(storageKey: string): boolean | null {
  try {
    const stored = window.localStorage.getItem(storageKey);
    return stored === null ? null : stored === "true";
  } catch {
    // localStorage が使えない環境ではデフォルト値のまま表示する
    return null;
  }
}
