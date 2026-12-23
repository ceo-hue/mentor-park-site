import styles from "./toggles.module.css";

/** 켜고 끄기: 끄면 초승달이 뜬 밤, 켜면 해가 떠오른다. aria-pressed(aria-checked) 버튼의 첫 자식으로 둔다. */
export const Sunrise = () => <i className={styles.sun} aria-hidden="true"><i /></i>;

/** 공개와 비공개: 닫으면 달이 해를 가린 일식, 열면 해가 나와 낮이 된다. 옆에 글이나 스위치 역할이 따로 있어야 한다. */
export const Eclipse = ({ open, size = 24, className = "" }: { open: boolean; size?: number; className?: string }) =>
  <i className={styles.eclipse + " " + className} data-open={open || undefined} style={{ fontSize: size }} aria-hidden="true"><i /></i>;

/** 펼치고 접기: 고리가 누워 있으면 접힘, 서면 펼침. aria-expanded 버튼이나 summary 안에 둔다. */
export function Saturn({ size = 26 }: { size?: number }) {
  return <svg className={styles.saturn} viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
    <g><path d="M2 16a14 4.8 0 0 1 28 0" /></g>
    <circle cx="16" cy="16" r="7.6" />
    <circle cx="13.6" cy="13.4" r="3" />
    <g><path d="M2 16a14 4.8 0 0 0 28 0" /></g>
  </svg>;
}

/** 날짜 담기: 담으면 초승달이 보름달로 차오른다. */
export const Moon = ({ full }: { full: boolean }) => <i className={styles.moon} data-full={full || undefined} aria-hidden="true" />;
