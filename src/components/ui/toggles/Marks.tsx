import styles from "./toggles.module.css";

/** 목록을 여는 토글 끝의 토성: 그 서비스 색의 행성에 고리가 뜬다. art 와 data-art 를 입힌 상자의 버튼 안에 둔다. */
export const Saturn = () => <span className={styles.orb} aria-hidden="true"><i className={styles.ball} /></span>;

/** 고르는 메뉴의 배경: 마우스를 올리면 아침 하늘에 해가 떠오른다. 링크나 버튼의 마지막 자식으로 두고, 펼치는 칸에는 peek 을 준다. */
export const Horizon = ({ peek }: { peek?: boolean }) => <b className={styles.horizon} data-peek={peek || undefined} aria-hidden="true"><b /></b>;

/** 켜고 끄기: 끄면 초승달이 뜬 밤, 켜면 달이 옆으로 곧게 넘어가 해가 된다. aria-pressed(aria-checked) 버튼의 첫 자식으로 둔다. */
export const Sunrise = () => <i className={styles.sun} aria-hidden="true"><i /></i>;

/** 공개와 비공개: 닫으면 달이 해를 가린 일식, 열면 해가 나와 낮이 된다. 옆에 글이나 스위치 역할이 따로 있어야 한다. */
export const Eclipse = ({ open, size = 24, className = "" }: { open: boolean; size?: number; className?: string }) =>
  <i className={styles.eclipse + " " + className} data-open={open || undefined} style={{ fontSize: size }} aria-hidden="true"><i /></i>;

/** 펼치고 접기: 접으면 밤색 ＋, 펼치면 해가 뜬 －. 켜고 끄는 Sunrise 와 뜻이 다르므로 모양도 다르다. aria-expanded 버튼이나 summary 안에 둔다. */
export const Dawn = ({ size = 26 }: { size?: number }) => <i className={styles.fold} style={{ fontSize: Math.round(size * .74) }} aria-hidden="true"><i /></i>;

/** 날짜 담기: 담으면 초승달이 보름달로 차오른다. */
export const Moon = ({ full }: { full: boolean }) => <i className={styles.moon} data-full={full || undefined} aria-hidden="true" />;

/** 빠져나가기(로그아웃): 평소에는 얇은 빛의 테두리, 마우스를 올리면 고리가 타오르고 글자가 끌려온다. 누르면 effects 의 engulf. 크기는 글자를 따른다. */
export const BlackHole = () => <i className={styles.hole} data-hole="" aria-hidden="true"><i /></i>;
