import type { Metadata } from "next";
import { InvitationPage } from "@/features/households/presentation/InvitationPage";

export const metadata: Metadata = {
  title: "家への招待",
  // 招待 URL にはトークンが含まれるため、遷移先へ URL を送らない
  referrer: "no-referrer",
};

type PageProps = { params: Promise<{ token: string }> };

export default async function Page({ params }: PageProps) {
  const { token } = await params;
  return <InvitationPage key={token} token={token} />;
}
