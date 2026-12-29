import { Dawn } from "@/components/ui/toggles/Marks";
import { brand } from "@/content/site";

/** 서비스 브랜드와 사업자등록증의 운영 사업자를 구분한다. */
export function BusinessInfo({compact = false}: {compact?:boolean}) {
  const info = <div className="grid gap-1 break-keep">
    <p>운영사 오리진 파트너스　대표 김지영</p>
    <p>사업자등록번호 211-17-64693</p>
    <p>경기도 성남시 분당구 판교역로192번길 16, 8층 806호 D248 (삼평동, 판교타워)</p>
    {compact && <p><a href={"tel:" + brand.phone.replaceAll(".", "")}>{brand.phone}</a>　<a href={"mailto:" + brand.email}>{brand.email}</a></p>}
  </div>;
  return compact ? <details><summary>사업자 정보<Dawn size={18}/></summary>{info}</details> : info;
}
