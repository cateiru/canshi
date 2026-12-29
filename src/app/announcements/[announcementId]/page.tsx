import { AnnouncementPage } from "@/presentation/announcements/AnnouncementPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "お知らせ" });

type PageProps = { params: { announcementId: string } };

export default function Page({ params }: PageProps) {
  const { announcementId } = params;
  return <AnnouncementPage key={announcementId} id={announcementId} />;
}
