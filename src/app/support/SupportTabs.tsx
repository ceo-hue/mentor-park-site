import Link from "next/link";
import styles from "./tabs.module.css";

/** The two finders inside 정부지원사업: programs and investors. small: 오른쪽 결과 창 머리에 둘 때 */
export default function SupportTabs({ current, small }: { current: "programs" | "investors"; small?: boolean }) {
  return (
    <nav className={styles.tabs} aria-label="정부지원사업 메뉴" data-small={small || undefined}>
      <Link href="/support" aria-current={current === "programs" ? "page" : undefined}>
        지원사업<span> 찾기</span>
      </Link>
      <Link href="/support/investors" aria-current={current === "investors" ? "page" : undefined}>
        투자자<span> 찾기</span>
      </Link>
    </nav>
  );
}
