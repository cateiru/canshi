import type { Metadata } from "next";
import { UnsubscribePage } from "@/features/email-notifications/presentation/UnsubscribePage";

export const metadata: Metadata = {
  title: "メールの配信停止",
  // URL にトークンが含まれるため、遷移先へ URL を送らない
  referrer: "no-referrer",
  robots: { index: false },
};

type UnsubscribeRouteProps = {
  params: Promise<{ token: string }>;
};

export default async function UnsubscribeRoute({
  params,
}: UnsubscribeRouteProps) {
  const { token } = await params;
  return <UnsubscribePage token={token} />;
}
