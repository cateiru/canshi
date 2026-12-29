import { InvitationPage } from "@/presentation/households/InvitationPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({
  title: "家への招待",
  // 招待 URL にはトークンが含まれるため、遷移先へ URL を送らない
  noReferrer: true,
});

type PageProps = { params: { token: string } };

export default function Page({ params }: PageProps) {
  const { token } = params;
  return <InvitationPage key={token} token={token} />;
}
