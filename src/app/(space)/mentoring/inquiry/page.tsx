import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { BusinessInfo } from "@/components/BusinessInfo";
import { PolicyLinks } from "@/components/PolicyLinks";
import { publicExperts } from "@/lib/mentoring/project-pool";
import { requesterContact } from "@/lib/mentoring/requester-contact";
import { InquirySpace } from "./InquirySpace";

// 이 화면은 멘토링의 밝은 틀(MentoringShell) 대신 3D 설계 화면과 같은 우주를 쓴다. 그래서 (space) 묶음에 둔다.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "프로젝트 의뢰 | 온에어플래닛",
  description: "사업개발 분야와 협업 방식에 맞는 전문가와 진행하는 온에어플래닛 프로젝트 의뢰입니다.",
  alternates: { canonical: "/mentoring/inquiry" },
};

export default async function ProjectInquiryPage() {
  const [experts,contact]=await Promise.all([publicExperts(),requesterContact()]);
  return <InquirySpace submissionId={randomUUID()} experts={experts} contact={contact}>
    <BusinessInfo />
    <PolicyLinks />
  </InquirySpace>;
}
