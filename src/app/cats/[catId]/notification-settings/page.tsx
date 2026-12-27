import type { Metadata } from "next";
import { CatNotificationSettingsPage } from "@/features/notifications/presentation/CatNotificationSettingsPage";

export const metadata: Metadata = { title: "通知設定" };

type PageProps = { params: Promise<{ catId: string }> };

export default async function Page({ params }: PageProps) {
  const { catId } = await params;
  return <CatNotificationSettingsPage key={catId} catId={catId} />;
}
