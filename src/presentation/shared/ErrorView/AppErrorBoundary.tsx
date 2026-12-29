import { Component, type ReactNode } from "react";
import { ServerErrorView } from "./ServerErrorView";

type AppErrorBoundaryProps = { children: ReactNode };

/**
 * ヘッダーなど、すべてのページで共通の部分（`src/app/root.tsx`）のエラーを受け持つ。
 * ページの中身のエラーは `src/app/PageBoundary.tsx` が受け持つ
 */
export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  { hasError: boolean }
> {
  override state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  override render() {
    return this.state.hasError ? <ServerErrorView /> : this.props.children;
  }
}
