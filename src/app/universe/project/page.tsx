import { shareImage } from "@/content/site";
import type { Metadata } from "next";
import { worlds } from "@/app/support/worlds";
import Project from "../project-design/Project";

const title = `${worlds.project.name} 3D · ${worlds.project.label} | 온에어플래닛`;
const description = "법인 설립 준비부터 고객 검증, 제품 개발, B2B 영업, 제휴와 투자 유치까지 필요한 분야와 협업 방식을 선택하세요.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/universe/project" },
  openGraph: { title, description, url: "/universe/project", images: [shareImage] },
};

/** 3D로 범위 설계하기: 프로젝트 의뢰의 첫 화면. 다른 3D 공간은 사이트 관리의 개발 페이지로 옮겼다 */
export default function ProjectPage() {
  return <Project />;
}
