import { InquiryPage } from "@/presentation/inquiries/InquiryPage";
import { pageMeta } from "@/presentation/shared/pageMeta";

export const meta = pageMeta({ title: "お問い合わせ" });

type PageProps = { params: { inquiryId: string } };

export default function Page({ params }: PageProps) {
  const { inquiryId } = params;
  return <InquiryPage key={inquiryId} id={inquiryId} />;
}
