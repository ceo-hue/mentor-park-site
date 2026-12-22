import s from "./consent.module.css";

export function PolicyLinks() {
  return <nav className={s.links} aria-label="서비스 정책">
    <a href="/terms">이용약관</a>
    <a href="/privacy"><strong>개인정보처리방침</strong></a>
  </nav>;
}
