import { UnsubscribePage } from "@/features/email-notifications/presentation/UnsubscribePage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({
  title: "メールの配信停止",
  // URL にトークンが含まれるため、遷移先へ URL を送らない
  noReferrer: true,
  noindex: true,
});

type UnsubscribeRouteProps = {
  params: { token: string };
};

export default function UnsubscribeRoute({ params }: UnsubscribeRouteProps) {
  const { token } = params;
  return <UnsubscribePage token={token} />;
}
