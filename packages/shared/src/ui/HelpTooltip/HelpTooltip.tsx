"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button, OverlayArrow, Popover } from "react-aria-components";
import { TbHelpCircle } from "react-icons/tb";
import { AnchorLink, type LinkComponentProps } from "../Link/Link";
import { ScaledIcon } from "../ScaledIcon/ScaledIcon";
import styles from "./HelpTooltip.module.css";

/**
 * 見出しの隣に置くため、見出しのアイコンと同じ大きさにする（標準の文字サイズでの px）。
 * 変えるときは、縦の位置の計算（HelpTooltip.module.css の translate の 9px）も半分の値に直す
 */
const HELP_ICON_SIZE = 18;

/** マウスが「?」と吹き出しの間を移るあいだ、閉じずに待つ時間（ミリ秒） */
const HOVER_CLOSE_DELAY = 200;

export type HelpTooltipProps = LinkComponentProps & {
  /** 「?」ボタンの読み上げ用の名前（「記録方法のヘルプ」など） */
  "aria-label": string;
  /** 吹き出しに出すヘルプの名前。押すと `href` のページへ移る */
  label: string;
  /** ヘルプページの URL */
  href: string;
};

/**
 * 見出しのすぐ右に置く「?」。ヘルプの名前を吹き出しで出し、吹き出しを押すとヘルプページへ移る。
 * 見出しの文字と縦の中央がそろうよう、見出しと一緒に `align-items: baseline` の flex に入れ、
 * その文字サイズを見出しと同じにする。
 *
 * マウスは乗せるだけで開き、離すと閉じる。押したとき（タッチ・キーボードも）は開いたままにし、
 * もう一度押す・外側を押す・Esc・スクロールで閉じる。
 * react-aria の Tooltip はタッチで開かず、中に押せるものも置けないため、Popover で作る
 */
export function HelpTooltip({
  "aria-label": ariaLabel,
  label,
  href,
  linkComponent: Link = AnchorLink,
}: HelpTooltipProps) {
  // 何で開いたか。マウスを乗せて開いたときだけ、離すと閉じる
  const [openedBy, setOpenedBy] = useState<"hover" | "press" | null>(null);
  const isOpen = openedBy !== null;

  const contentId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | undefined>(undefined);
  const shouldFocusLinkRef = useRef(false);

  const cancelClose = () => window.clearTimeout(closeTimerRef.current);

  const close = () => {
    cancelClose();
    setOpenedBy(null);
  };

  const openByHover = () => {
    cancelClose();
    setOpenedBy((current) => current ?? "hover");
  };

  const closeByHoverEnd = () => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(
      () => setOpenedBy((current) => (current === "hover" ? null : current)),
      HOVER_CLOSE_DELAY,
    );
  };

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  // 吹き出しは body の末尾に描くため、キーボード・読み上げで開いたときはリンクへフォーカスを移す。
  // 閉じると Popover が「?」へ戻す
  useEffect(() => {
    if (isOpen && shouldFocusLinkRef.current) {
      contentRef.current?.querySelector("a")?.focus({ preventScroll: true });
    }
    shouldFocusLinkRef.current = false;
  }, [isOpen]);

  // ほかの操作を妨げない Popover（isNonModal）は、外側を押しても閉じず、Esc もフォーカスが
  // 中にあるときしか効かないため、開いているあいだだけここで受ける
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !triggerRef.current?.contains(target) &&
        !contentRef.current?.contains(target)
      ) {
        setOpenedBy(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenedBy(null);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isOpen]);

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-controls={isOpen ? contentId : undefined}
        // react-aria の hover は、タッチのあとに起こる擬似的な hover を含まない
        onHoverStart={openByHover}
        onHoverEnd={closeByHoverEnd}
        onPress={({ pointerType }) => {
          if (openedBy === "press") {
            close();
            return;
          }
          cancelClose();
          shouldFocusLinkRef.current =
            pointerType === "keyboard" || pointerType === "virtual";
          setOpenedBy("press");
        }}
      >
        <ScaledIcon
          icon={TbHelpCircle}
          aria-hidden="true"
          size={HELP_ICON_SIZE}
        />
      </Button>
      <Popover
        isNonModal
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) {
            close();
          }
        }}
        // 「?」を押したときの開閉は onPress に任せる
        shouldCloseOnInteractOutside={(element) =>
          !triggerRef.current?.contains(element)
        }
        triggerRef={triggerRef}
        placement="top"
        offset={0}
        className={styles.popover}
      >
        <div
          ref={contentRef}
          id={contentId}
          className={styles.content}
          onPointerEnter={cancelClose}
          onPointerLeave={({ pointerType }) => {
            if (pointerType !== "touch") {
              closeByHoverEnd();
            }
          }}
        >
          <Link href={href} className={styles.link}>
            {label}
          </Link>
          <OverlayArrow className={styles.arrow}>
            <svg
              className={styles.arrowIcon}
              width={12}
              height={6}
              viewBox="0 0 12 6"
              aria-hidden="true"
            >
              <path d="M0 0L6 6L12 0Z" />
            </svg>
          </OverlayArrow>
        </div>
      </Popover>
    </>
  );
}
