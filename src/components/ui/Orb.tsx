import styles from "./planet.module.css";

/**
 * 누르면 다른 곳으로 가는 버튼 끝의 토성. 화살표 대신 쓰는 온에어플래닛의 표시다.
 * 큰 행성 버튼(planet.module.css 의 sky 또는 light)에서는 버튼 높이에 맞고, 누르면 별이 튄다 (Stardust.tsx).
 * small 은 작은 버튼과 메뉴용으로, 글자 크기에 맞춘다. 펼치고 접기에는 toggles/Marks 의 Saturn 을 쓴다.
 */
export function Orb({ small = false }: { small?: boolean }) {
  return <span className={small ? styles.small : styles.orb} aria-hidden="true" data-star={small ? undefined : ""}>
    <i className={styles.ball} />
  </span>;
}
