import type { ReactNode } from "react";

/** 項（番号付きの段落）。号（箇条書き）を持つときは、その前の文を `lead` に、号を `items` に置く */
export type LegalClause =
  | ReactNode
  | {
      lead: ReactNode;
      items: ReactNode[];
    };

/**
 * 規約の条・ポリシーの節。見出しの番号（「第 N 条」「N.」）は並び順から付けるため、本文の中で
 * ほかの条・節を番号で指さない
 */
export type LegalSection = {
  /** ページ内リンク（`/terms#<id>` など）に使う、条・節を表す英語の ID */
  id: string;
  title: string;
  clauses: LegalClause[];
};

/**
 * 最後の改定。適用を始める日の前に読んだ人にも、いつから何が変わるかと、それまでの内容が分かるよう、
 * ページの先頭に出す
 */
export type LegalAmendment = {
  /** 適用を始める日（`YYYY-MM-DD`）。末尾に「改定日」としても出す */
  effectiveOn: string;
  changes: {
    /** 何が変わるか */
    summary: ReactNode;
    /** 改定前の文 */
    before: ReactNode;
  }[];
};

/** 見出しの番号の付け方。`article` は「第 N 条（見出し）」、`section` は「N. 見出し」 */
export type LegalNumbering = "article" | "section";

/** 条・節の見出し */
export function legalSectionHeading(
  numbering: LegalNumbering,
  index: number,
  title: string,
) {
  return numbering === "article"
    ? `第${index + 1}条（${title}）`
    : `${index + 1}. ${title}`;
}

/** `2026-12-10` を「2026年12月10日」にする */
export function formatLegalDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return `${year}年${month}月${day}日`;
}
