import type { Metadata } from "next";
import { InquiryPage } from "@/features/inquiries/presentation/InquiryPage";

export const metadata: Metadata = { title: "お問い合わせ" };

type PageProps = { params: Promise<{ inquiryId: string }> };

export default async function Page({ params }: PageProps) {
  const { inquiryId } = await params;
  return <InquiryPage key={inquiryId} id={inquiryId} />;
}
