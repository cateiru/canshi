import {
  BreakingChangeType,
  buildSchema,
  DangerousChangeType,
  findSchemaChanges,
} from "graphql";

export type GraphqlSchemaChanges = {
  /** 互換性を壊す変更。古い版のスマホアプリが動かなくなる（項目の削除・型の変更・必須の引数の追加など） */
  breaking: string[];
  /** 壊すとは限らないが、アプリの作りによっては影響する変更（enum の値の追加・引数の既定値の変更など） */
  dangerous: string[];
};

/** 2 つの `schema.graphql` の中身を比べ、互換性に関わる変更を返す */
export function compareGraphqlSchemas(
  base: string,
  current: string,
): GraphqlSchemaChanges {
  const changes = findSchemaChanges(buildSchema(base), buildSchema(current));
  const descriptions = (types: Record<string, string>) =>
    changes
      .filter(({ type }) => Object.hasOwn(types, type))
      .map(({ description }) => description);
  return {
    breaking: descriptions(BreakingChangeType),
    dangerous: descriptions(DangerousChangeType),
  };
}
