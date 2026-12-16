import type { Instrumentation } from "next";
import { errorNameOf } from "@/features/shared/logError";

/** Next.js が捕まえた例外のログの `event`。Mackerel で絞り込むときに使う */
const REQUEST_ERROR_EVENT = "app.request_error";

/**
 * Next.js が捕まえた例外（ページの表示・Route Handler・Server Action）を、構造化イベントとして残す。
 * Tail Worker（`packages/log-forwarder`）が Mackerel に送る。ページを途中まで返した後の例外は応答が 200 になり、
 * Tail Worker の失敗の要約（5xx の応答）では拾えないため、ここで出す。
 *
 * 例外そのものは Next.js が console.error で Workers Logs に残すため、ここでは利用者のデータを含まない項目だけを
 * 出す。`routePath` は `/cats/[catId]` のようなルートの形で、実際の ID を含まない。`digest` はエラーの画面に
 * 出している ID で、問い合わせを受けたときにログを探すのに使う
 */
export const onRequestError: Instrumentation.onRequestError = (
  error,
  _request,
  { routePath, routeType },
) => {
  const digest =
    error instanceof Error && "digest" in error ? error.digest : undefined;
  console.error({
    event: REQUEST_ERROR_EVENT,
    errorName: errorNameOf(error),
    routePath,
    routeType,
    ...(typeof digest === "string" ? { digest } : {}),
  });
};
