import type { CodegenConfig } from "@graphql-codegen/cli";

const scalars = {
  ID: "string",
  LocalDate: "string",
  LocalTime: "string",
  DateTime: "string",
};

/*
 * 画面の GraphQL のクエリ（`src/**` の `.graphql`）の型を、`schema.graphql` から作る（`pnpm graphql:codegen`）。
 * クエリのファイルごとに、隣へ `<名前>.generated.ts` を作る。1 つのファイルにまとめると、どのページでも
 * すべての画面のクエリをブラウザに送ってしまうため。作ったものもコミットする
 */
const config: CodegenConfig = {
  schema: "schema.graphql",
  documents: "src/**/*.graphql",
  generates: {
    "src/": {
      preset: "near-operation-file",
      presetConfig: {
        extension: ".generated.ts",
      },
      plugins: ["typescript-operations", "typed-document-node"],
      config: {
        // クエリを構文木ではなく文字列で持ち、graphql のライブラリをブラウザに送らない
        documentMode: "string",
        enumsAsTypes: true,
        useTypeImports: true,
        strictScalars: true,
        scalars,
      },
    },
  },
};

export default config;
