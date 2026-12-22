import Link from "next/link";
import { LogoMark } from "@/components/ui/LogoMark";
import glass from "./glass.module.css";
import styles from "./subBrand.module.css";

/**
 * 머리 왼쪽 로고 자리: 행성 심볼 옆에 이 화면의 이름.
 * 영문 이름(SUPPORT BRAIN · INVESTOR DNA)은 로고 글꼴로 쓴다. heading: 이 이름이 화면의 제목일 때
 */
export function SubBrand({ name, heading }: { name: string; heading?: boolean }) {
  const Name = heading ? "h1" : "b";
  return (
    <Link className={`${styles.brand} ${glass.island}`} href="/" data-latin={/^[A-Z ]+$/.test(name) || undefined} aria-label={`온에어플래닛 홈 · ${name}`}>
      <LogoMark className={styles.mark} />
      <Name>{name}</Name>
    </Link>
  );
}
