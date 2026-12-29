/** 一覧の URL で指定した位置。どちらもなければ先頭のページ */
export type CursorPage = { after?: string; before?: string };

type SearchParam = string | string[] | undefined;

/** URL の `?after=…`・`?before=…` を読む。両方あれば `after` を使う */
export function parseCursorPage(params: {
  after?: SearchParam;
  before?: SearchParam;
}): CursorPage {
  const after = first(params.after);
  if (after) {
    return { after };
  }
  const before = first(params.before);
  return before ? { before } : {};
}

function first(value: SearchParam): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
