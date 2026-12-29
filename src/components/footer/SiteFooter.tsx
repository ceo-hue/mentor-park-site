import Link from "next/link";
import { BusinessInfo } from "@/components/BusinessInfo";
import { PolicyLinks } from "@/components/PolicyLinks";
import { brand } from "@/content/site";
import s from "./footer.module.css";

/**
 * 방문자 화면의 공통 푸터: 소개 화면(/about) 마지막 장면의 행성 지평선과 일출.
 * 하단 줄은 소개 링크만 빼고 소개 화면(Voyage)과 같다. 바꿀 때는 두 곳을 함께 바꾼다.
 */
export function SiteFooter() {
  return (
    <footer className={s.foot}>
      <div className={s.base}>
        <small>© {new Date().getFullYear()} {brand.nameEn}</small>
        <a href={"tel:" + brand.phone.replaceAll(".", "")}>{brand.phone}</a>
        <a href={"mailto:" + brand.email}>{brand.email}</a>
        <Link href="/about" prefetch={false}>온에어플래닛 소개</Link>
        <Link href="/universe/project" prefetch={false}>프로젝트 의뢰</Link>
        <BusinessInfo compact />
        <PolicyLinks />
      </div>
    </footer>
  );
}
