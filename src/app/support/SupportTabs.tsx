import Link from "next/link";
import styles from "./tabs.module.css";

/** The two finders inside 정부지원사업: programs and investors. */
export default function SupportTabs({ current }: { current: "programs" | "investors" }) {
  return (
    <nav className={styles.tabs} aria-label="정부지원사업 메뉴">
      <Link href="/support" aria-current={current === "programs" ? "page" : undefined}>
        지원사업<span> 찾기</span>
      </Link>
      <Link href="/support/investors" aria-current={current === "investors" ? "page" : undefined}>
        투자자<span> 찾기</span>
      </Link>
    </nav>
  );
}
