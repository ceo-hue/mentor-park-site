import styles from "./planet.module.css";

const paths = {
  next: "M4 12h16m-7-7 7 7-7 7",
  /** 새 창으로 열리는 바깥 사이트 */
  out: "M7 17 17 7M8.5 7H17v8.5",
};

/** 행성 버튼 끝에 다는 빛나는 행성. 버튼에는 planet.module.css 의 sky 또는 light 를 입힌다. */
export function Orb({ to = "next" }: { to?: keyof typeof paths }) {
  return <span className={styles.orb} aria-hidden="true">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={paths[to]} /></svg>
  </span>;
}
