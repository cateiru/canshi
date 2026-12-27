import type { Metadata } from "next";
import { AnnouncementPage } from "@/features/announcements/presentation/AnnouncementPage";

export const metadata: Metadata = { title: "お知らせ" };

type PageProps = { params: Promise<{ announcementId: string }> };

export default async function Page({ params }: PageProps) {
  const { announcementId } = await params;
  return <AnnouncementPage key={announcementId} id={announcementId} />;
}
