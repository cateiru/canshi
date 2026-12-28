import { AnnouncementPage } from "@/features/announcements/presentation/AnnouncementPage";
import { pageMeta } from "@/features/shared/pageMeta";

export const meta = pageMeta({ title: "お知らせ" });

type PageProps = { params: { announcementId: string } };

export default function Page({ params }: PageProps) {
  const { announcementId } = params;
  return <AnnouncementPage key={announcementId} id={announcementId} />;
}
