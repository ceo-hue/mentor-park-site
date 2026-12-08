/**
 * 연락처 옆 '전화'·'문자' 버튼. 스마트폰에서 누르면 바로 전화 앱·문자 앱이 열린다 (안드로이드·아이폰 모두).
 * 컴퓨터에서는 연결된 앱(예: 휴대폰 연결, FaceTime)이 있으면 그것으로 열린다.
 */
export const dialable = (phone: string) => phone.replace(/[^+\d]/g, "");

const pill = "inline-flex min-h-8 items-center gap-1 rounded-full border border-planet-ink/40 bg-white px-3 text-xs font-bold text-planet-ink hover:border-planet-ink hover:bg-sky-0";

export function PhoneLinks({ phone, name, className = "" }: { phone: string; name?: string; className?: string }) {
  const number = dialable(phone);
  if (number.length < 7) return null;
  return (
    <span className={`inline-flex flex-wrap gap-1.5 ${className}`}>
      <a href={`tel:${number}`} className={pill} aria-label={name ? `${name} 님에게 전화` : "전화 걸기"}>
        <span aria-hidden="true">📞</span> 전화
      </a>
      <a href={`sms:${number}`} className={pill} aria-label={name ? `${name} 님에게 문자` : "문자 보내기"}>
        <span aria-hidden="true">💬</span> 문자
      </a>
    </span>
  );
}
