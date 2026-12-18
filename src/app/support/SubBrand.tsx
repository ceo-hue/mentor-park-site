import Link from "next/link";
import { LogoMark } from "@/components/ui/LogoMark";
import styles from "./subBrand.module.css";

/** 머리 왼쪽 로고 자리: 행성 심볼 옆에 이 화면의 이름 (SUPPORT BRAIN · INVESTOR DNA) */
export function SubBrand({ name }: { name: string }) {
  return (
    <Link className={styles.brand} href="/" aria-label={`온에어플래닛 홈 · ${name}`}>
      <LogoMark className={styles.mark} />
      <b>{name}</b>
    </Link>
  );
}
