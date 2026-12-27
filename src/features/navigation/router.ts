"use client";

// 画面から使う、ルーターの機能をまとめる。ルーターを替えるとき（#1037）に、画面を 1 つずつ直さずに済むようにするため、
// 画面と共通の部品は、`next/navigation` を直接使わず、ここから import する（Biome で禁止している）。
// リンクは `./Link` に分けている（テストでこのファイルだけを置き換えても、リンクは動くようにするため）
export {
  notFound,
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
