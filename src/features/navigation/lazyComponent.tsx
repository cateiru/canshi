"use client";

import { type ComponentType, lazy, type ReactNode, Suspense } from "react";

/**
 * 表示するときに初めて JavaScript を読み込む部品を作る。グラフのように、大きなライブラリを使い、
 * 一部のページでしか表示しないものに使う。読み込むあいだは `placeholder` を表示する
 */
export function lazyComponent<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
  placeholder: ReactNode,
): ComponentType<Props> {
  const Loaded = lazy(load);
  return function LazyComponent(props: Props) {
    return (
      <Suspense fallback={placeholder}>
        <Loaded {...props} />
      </Suspense>
    );
  };
}
