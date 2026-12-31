import { type SQL, sql } from "drizzle-orm";
import { chunk, D1_MAX_COMPOUND_SELECTS } from "./batch";

/**
 * SELECT の文を `UNION ALL` でつなげる。D1 では一度につなげられる数に上限があるため、それより多ければ、上限の数ずつ
 * まとめたものを、もう一度つなげる。どの文も、同じ列を同じ順に読むこと
 */
export function unionAll(selects: readonly SQL[]): SQL {
  if (selects.length <= D1_MAX_COMPOUND_SELECTS) {
    return sql.join([...selects], sql` UNION ALL `);
  }
  return unionAll(
    chunk(selects, D1_MAX_COMPOUND_SELECTS).map(
      (part) => sql`SELECT * FROM (${unionAll(part)})`,
    ),
  );
}
