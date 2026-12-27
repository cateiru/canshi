import { getCloudflareContext } from "@opennextjs/cloudflare";
import { redirect } from "next/navigation";
import { unsubscribePagePath } from "@/features/email-notifications/domain/unsubscribe";
import { unsubscribeByToken } from "@/features/email-notifications/presentation/unsubscribe";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ token: string }> };

const HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "no-store",
  // URL にトークンを含むため、検索エンジンに載せない
  "X-Robots-Tag": "noindex",
};

/**
 * メールの `List-Unsubscribe` の URL。メールアプリの「配信停止」を押すと、メールのサービスがここに POST するので、
 * 確かめるページを挟まずに止める（RFC 8058 の One-Click）。
 *
 * Cookie なしで送られ、リダイレクトすると止められないことがあるため、URL のトークンだけで止めて 200 を返す。
 * 本文（`List-Unsubscribe=One-Click`）は、この URL の使い道が 1 つだけなので読まない
 */
export async function POST(_request: Request, { params }: RouteContext) {
  const { token } = await params;
  return (await unsubscribeByToken(token, getCloudflareContext().env))
    ? new Response("メールでの通知を止めました", { headers: HEADERS })
    : new Response("このリンクではメールを止められません", {
        status: 400,
        headers: HEADERS,
      });
}

/** One-Click に対応していないメールアプリは、同じ URL をブラウザで開くため、確かめるページに送る */
export async function GET(_request: Request, { params }: RouteContext) {
  const { token } = await params;
  redirect(unsubscribePagePath(token));
}
