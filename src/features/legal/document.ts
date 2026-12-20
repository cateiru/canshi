import type { ReactNode } from "react";

/** 改定で変わった文の一部。印のないものは、改定の前後で変わらない語句 */
export type RevisionPart =
  | ReactNode
  | { added: ReactNode }
  | { removed: ReactNode };

/**
 * 改定で変わった文。足した語句・消した語句に印を付けて並べ、本文（改定後の文）と、改定前と改定後の
 * 差分の両方をここから作る。まるごと足した・消した文は、印を付けた 1 つだけを置く
 */
export type LegalRevision = { revision: RevisionPart[] };

/** 項・号の文 */
export type LegalText = ReactNode | LegalRevision;

/** 項（番号付きの段落）。号（箇条書き）を持つときは、その前の文を `lead` に、号を `items` に置く */
export type LegalClause =
  | LegalText
  | {
      lead: LegalText;
      items: LegalText[];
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
 * 改定。適用を始める日の前に読んだ人にも、いつから何が変わるかが分かるよう、最後の改定の要約を本文の
 * ページの先頭に出す。改定前と改定後の差分は、過去の改定も含めて差分のページに残す
 */
export type LegalAmendment = {
  /** 適用を始める日（`YYYY-MM-DD`）。差分のページの URL にも使い、最後の改定の日は本文の末尾にも出す */
  effectiveOn: string;
  /** 何が変わるかの要約 */
  summary: ReactNode[];
  /** この改定の後の本文。この改定で変わった文を `revised` で書いたもの */
  sections: LegalSection[];
};

/** 本文に、その改定で変わった文を書く。例：`revised("ログインのコード", { added: "と通知" }, "のメール")` */
export function revised(...parts: RevisionPart[]): LegalRevision {
  return { revision: parts };
}

function hasKey<Key extends string>(
  value: unknown,
  key: Key,
): value is Record<Key, unknown> {
  return typeof value === "object" && value !== null && key in value;
}

export function hasItems(
  clause: LegalClause,
): clause is Extract<LegalClause, { items: unknown }> {
  return hasKey(clause, "lead") && hasKey(clause, "items");
}

function isRevision(text: LegalText): text is LegalRevision {
  return hasKey(text, "revision");
}

/** 文を、改定で変わった語句と変わらない語句に分けたもの */
export type RevisionRun = { content: ReactNode; isChanged: boolean };

/** 改定前・改定後の文。その時点になかった文（まるごと足した・消した文）は空の配列にする */
export function revisionRuns(
  text: LegalText,
  side: "before" | "after",
): RevisionRun[] {
  if (!isRevision(text)) {
    return [{ content: text, isChanged: false }];
  }
  return text.revision.flatMap((part): RevisionRun[] => {
    if (hasKey(part, "added")) {
      return side === "after" ? [{ content: part.added, isChanged: true }] : [];
    }
    if (hasKey(part, "removed")) {
      return side === "before"
        ? [{ content: part.removed, isChanged: true }]
        : [];
    }
    return [{ content: part, isChanged: false }];
  });
}

/** 改定後も残っている文か。まるごと消した文は、差分にだけ出して本文には出さない */
export function isInForce(text: LegalText) {
  return revisionRuns(text, "after").length > 0;
}

/** 改定で変わった文を、本文の並び順に返す */
export function revisedTexts(section: LegalSection): LegalRevision[] {
  return section.clauses
    .flatMap((clause): LegalText[] =>
      hasItems(clause) ? [clause.lead, ...clause.items] : [clause],
    )
    .filter(isRevision);
}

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
