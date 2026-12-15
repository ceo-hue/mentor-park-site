import type { EventBackdrop as Kind } from "@/content/events";
import styles from "./backdrop.module.css";

/** 행사 페이지 배경 (화면에 고정). 기본은 온에어플래닛 우주 */
export function EventBackdrop({ kind }: { kind: Kind }) {
  return (
    <div aria-hidden="true" className={styles.layer}>
      {kind === "space" && (
        <>
          <div className={styles.sky} />
          <div className={styles.twinkle} />
          <div className={styles.planet} />
          <div className={styles.rim} />
          <div className={styles.shade} />
        </>
      )}
      {kind === "dawn" && (
        <>
          <div className={styles.dawn} />
          <div className={styles.dawnShade} />
        </>
      )}
      {kind === "navy" && (
        <>
          <div className={styles.navy} />
          <div className={styles.dots} />
        </>
      )}
    </div>
  );
}
