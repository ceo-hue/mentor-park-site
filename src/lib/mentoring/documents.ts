/**
 * 보낼 서류: 멘토가 설정 탭에 미리 올려 둔 서류 (회사 소개서, 멘토 이력서, 사업자등록증 등).
 * 고객 탭 '고객에게 보내기 → 서류'에서 골라 메일에 첨부한다.
 * 이 파일은 화면에서도 쓰므로 서버 전용 모듈을 불러오지 않는다.
 */

/** 자료함 구분: 개인자료(이력서·회사 소개서·사업자등록증) / 멘토 콘텐츠(가이드·템플릿·강의 자료) */
export type DocumentKind = "personal" | "content";
export const DOCUMENT_KINDS: { kind: DocumentKind; label: string; hint: string }[] = [
  { kind: "personal", label: "개인자료", hint: "멘토 이력서, 회사 소개서, 사업자등록증처럼 기관·기업이 요청할 때 보내는 서류" },
  { kind: "content", label: "멘토 콘텐츠", hint: "IR 가이드, 템플릿, 강의 자료처럼 멘티·기관에게 나눠 주는 자료" },
];
export const isDocumentKind = (v: unknown): v is DocumentKind => v === "personal" || v === "content";
/** 예전 서류는 구분이 없다 → 개인자료 */
export const kindOf = (d: Pick<MentorDocument, "kind">): DocumentKind => (d.kind === "content" ? "content" : "personal");

export type MentorDocument = { id: string; name: string; mime: string; size: number; created_at: string; kind?: DocumentKind | null };

/** 파일 한 개 (서버 요청 한 번에 실을 수 있는 크기) */
export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
/** 구분마다 올려 둘 수 있는 자료 수 */
export const MAX_DOCUMENTS = 20;
/** 멘티 안내 메일에 다운로드 버튼으로 넣을 수 있는 자료 수 */
export const MAX_INVITE_DOCUMENTS = 10;
/** 메일 한 통에 첨부할 수 있는 합계 (Gmail 한도 25MB보다 넉넉히 작게) */
export const MAX_MAIL_DOCUMENT_BYTES = 12 * 1024 * 1024;
/** 서류 메일은 요청한 곳에 보내는 답장이라 한 번에 보내는 사람 수를 줄인다 (첨부가 커서) */
export const MAX_DOCUMENT_RECIPIENTS = 10;
export const DOCUMENT_ACCEPT = ".pdf,.hwp,.hwpx,.docx,.pptx,.xlsx,.md,.markdown,.png,.jpg,.jpeg";

export const fileSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
