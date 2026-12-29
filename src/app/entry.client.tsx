import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";
import { NotFoundError } from "@/presentation/navigation/NotFoundError";
import { reloadOnStaleAssets } from "@/presentation/navigation/staleAssets";

reloadOnStaleAssets();

/** 見つからないページ（`notFound()`）は、想定した表示なので、エラーとして残さない */
function reportError(error: unknown) {
  if (!(error instanceof NotFoundError)) {
    // biome-ignore lint/suspicious/noConsole: ブラウザの開発者ツールにだけ出す（サーバーのログではない）
    console.error(error);
  }
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter onError={() => {}} />
    </StrictMode>,
    { onCaughtError: reportError },
  );
});
