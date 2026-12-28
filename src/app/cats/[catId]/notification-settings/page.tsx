import { CatNotificationSettingsPage } from "@/features/notifications/presentation/CatNotificationSettingsPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "通知設定" });

type PageProps = { params: { catId: string } };

export default function Page({ params }: PageProps) {
  const { catId } = params;
  return <CatNotificationSettingsPage key={catId} catId={catId} />;
}
