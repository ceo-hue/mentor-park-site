import { BusinessInfo } from "@/components/BusinessInfo";
import { PolicyLinks } from "@/components/PolicyLinks";
import s from "./footer.module.css";

/** 홈의 끝에 떠오르는 행성 띠. 다른 화면에는 두지 않는다. 첫 화면에 늘 있어야 하는 사업자 정보와 약관만 한 줄로 남긴다 */
export function SiteFooter() {
  return (
    <footer className={s.foot}>
      <div className={s.base}>
        <BusinessInfo compact />
        <PolicyLinks />
      </div>
    </footer>
  );
}
