import { INQUIRY_FIELDS, INQUIRY_MESSAGE_LIMIT } from "./inquiries";

/** 문의 · 멘토링 요청 양식 읽기 (서버 동작에서 같이 쓴다) */
export const inquiryId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function formField(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** 이름·연락처·내용·동의 확인 */
export function readContact(form: FormData) {
  if (formField(form, "website")) return { error: "요청을 처리하지 못했습니다." } as const; // 자동 입력 방지
  const id = formField(form, "submission_id");
  if (!inquiryId.test(id)) return { error: "화면을 새로고침한 뒤 다시 보내 주세요." } as const;
  for (const { name, label, required, maxLength } of INQUIRY_FIELDS) {
    const value = formField(form, name);
    if (required && !value) return { error: `${label} 항목을 입력해 주세요.` } as const;
    if (value.length > maxLength) return { error: `${label} 항목은 ${maxLength}자까지 입력할 수 있습니다.` } as const;
  }
  const email = formField(form, "email");
  const phone = formField(form, "phone");
  const message = formField(form, "message");
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return { error: "이메일 주소를 확인해 주세요." } as const;
  if (!/^[+\d().\s-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ""))) return { error: "전화번호를 확인해 주세요." } as const;
  if (!message || message.length > INQUIRY_MESSAGE_LIMIT) return { error: `내용을 ${INQUIRY_MESSAGE_LIMIT.toLocaleString("ko-KR")}자 이내로 입력해 주세요.` } as const;
  if (form.get("consent") !== "on") return { error: "정보 사용 안내를 읽고 동의해 주세요." } as const;
  return { id, name: formField(form, "name"), organization: formField(form, "organization"), email, phone, message } as const;
}
