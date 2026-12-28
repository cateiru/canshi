import { TbChevronLeft, TbChevronRight } from "react-icons/tb";
import { ButtonLink } from "../Button/ButtonLink";
import type { LinkComponentProps } from "../Link/Link";
import styles from "./Pagination.module.css";

export type CursorPaginationProps = LinkComponentProps & {
  /** 前のページへのリンク先。前のページがなければ省略する */
  previousHref?: string;
  /** 次のページへのリンク先。次のページがなければ省略する */
  nextHref?: string;
};

/**
 * 「前のページ」「次のページ」への移動リンクだけを並べるナビ。総ページ数がわからない一覧に使う
 * （わかるときは `Pagination`）。1 ページに収まる場合は何も表示しない
 */
export function CursorPagination({
  previousHref,
  nextHref,
  linkComponent,
}: CursorPaginationProps) {
  if (!previousHref && !nextHref) {
    return null;
  }

  return (
    <nav className={styles.cursorPagination} aria-label="ページ">
      {previousHref ? (
        <ButtonLink
          linkComponent={linkComponent}
          href={previousHref}
          variant="secondary"
          leftIcon={TbChevronLeft}
        >
          前のページ
        </ButtonLink>
      ) : null}
      {nextHref ? (
        <ButtonLink
          linkComponent={linkComponent}
          href={nextHref}
          variant="secondary"
          rightIcon={TbChevronRight}
          className={styles.next}
        >
          次のページ
        </ButtonLink>
      ) : null}
    </nav>
  );
}
