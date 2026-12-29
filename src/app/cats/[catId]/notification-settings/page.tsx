import { pageMeta } from "@/features/shared/pageMeta";
import { CatNotificationSettingsPage } from "@/presentation/notifications/CatNotificationSettingsPage";

export const meta = pageMeta({ title: "通知設定" });

type PageProps = { params: { catId: string } };

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <CatNotificationSettingsPage key={catId} catId={catId} />;
}
