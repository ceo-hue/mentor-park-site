"use server";

import { siteUrl } from "@/lib/mentoring/site";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { pushToMentor } from "@/lib/mentoring/push";
import { defaultMentor, findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import {
  INQUIRY_FIELDS,
  INQUIRY_LINK_LIMIT,
  INQUIRY_MESSAGE_LIMIT,
  INQUIRY_NOTE_LIMIT,
  PROJECT_STAGES,
  PROJECT_TOPICS,
  type InquiryDetails,
  type InquiryKind,
  type InquiryStatus,
} from "@/lib/mentoring/inquiries";
import { mailEnabled, mailInquiryReceived, mailNewInquiry } from "@/lib/mentoring/mail";
import { getStore } from "@/lib/mentoring/store";

type InquiryState = { error?: string; ok?: boolean };

const inquiryId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const STATUSES: InquiryStatus[] = ["requested", "reviewed", "done"];

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}


/** 이름·연락처·내용·동의 확인 (두 문의 공통) */
function readContact(form: FormData) {
  if (field(form, "website")) return { error: "요청을 처리하지 못했습니다." } as const; // 자동 입력 방지
  const id = field(form, "submission_id");
  if (!inquiryId.test(id)) return { error: "화면을 새로고침한 뒤 다시 보내 주세요." } as const;
  for (const { name, label, required, maxLength } of INQUIRY_FIELDS) {
    const value = field(form, name);
    if (required && !value) return { error: `${label} 항목을 입력해 주세요.` } as const;
    if (value.length > maxLength) return { error: `${label} 항목은 ${maxLength}자까지 입력할 수 있습니다.` } as const;
  }
  const email = field(form, "email");
  const phone = field(form, "phone");
  const message = field(form, "message");
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return { error: "이메일 주소를 확인해 주세요." } as const;
  if (!/^[+\d().\s-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ""))) return { error: "전화번호를 확인해 주세요." } as const;
  if (!message || message.length > INQUIRY_MESSAGE_LIMIT) return { error: `내용을 ${INQUIRY_MESSAGE_LIMIT.toLocaleString("ko-KR")}자 이내로 입력해 주세요.` } as const;
  if (form.get("consent") !== "on") return { error: "정보 사용 안내를 읽고 동의해 주세요." } as const;
  return { id, name: field(form, "name"), organization: field(form, "organization"), email, phone, message } as const;
}

async function saveInquiry(mentor: string, kind: InquiryKind, contact: Exclude<ReturnType<typeof readContact>, { error: string }>, details: InquiryDetails | null): Promise<InquiryState> {
  const store = getStore();
  if (!store) return { error: "현재 문의를 접수할 수 없습니다. 잠시 후 다시 시도해 주세요." };
  const inquiry = { ...contact, mentor, kind, details };
  let created: boolean;
  try {
    created = await store.createMentoringInquiry(inquiry);
  } catch (error) {
    console.error(error);
    return { error: "문의를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  // 처음 저장된 경우에만 알림 (같은 화면에서 두 번 눌러도 메일은 한 번)
  if (created && mailEnabled()) {
    const adminUrl = `${await siteUrl()}/mentoring/admin?tab=inquiries&mentor=${encodeURIComponent(mentor)}`;
    await Promise.allSettled([mailNewInquiry(inquiry, adminUrl), mailInquiryReceived(inquiry)]);
  }
  if (created) {
    after(() => pushToMentor(mentor, {
      title: kind === "project" ? "새 프로젝트 문의" : "새 멘토링 요청",
      body: `${contact.name}${contact.organization ? ` (${contact.organization})` : ""} · ${contact.message.replace(/\s+/g, " ").slice(0, 80)}`,
      url: `/mentoring/admin?mentor=${encodeURIComponent(mentor)}&tab=inquiries`,
      tag: `inquiry-${contact.id}`,
    }));
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}

/** 멘토 카드의 멘토링 요청 */
export async function submitMentoringInquiry(mentorSlug: string, _state: InquiryState, form: FormData): Promise<InquiryState> {
  const mentor = findMentor(mentorSlug);
  if (!mentor) return { error: "멘토 목록에서 요청 화면을 다시 열어 주세요." };
  const contact = readContact(form);
  if ("error" in contact) return { error: contact.error };
  return saveInquiry(mentor.slug, "mentoring", contact, null);
}

/** 사이트의 프로젝트 문의 (온에어플래닛 대표 멘토에게) */
export async function submitProjectInquiry(_state: InquiryState, form: FormData): Promise<InquiryState> {
  const contact = readContact(form);
  if ("error" in contact) return { error: contact.error };
  const stage = field(form, "stage");
  if (!(PROJECT_STAGES as readonly string[]).includes(stage)) return { error: "현재 단계를 골라 주세요." };
  const topics = form.getAll("topics").map(String).filter((t) => (PROJECT_TOPICS as readonly string[]).includes(t));
  if (!topics.length) return { error: "관심 분야를 하나 이상 골라 주세요." };
  const link = field(form, "link");
  if (link && (link.length > INQUIRY_LINK_LIMIT || !/^https?:\/\/\S+$/i.test(link))) return { error: "참고 링크는 http:// 또는 https://로 시작하는 주소로 입력해 주세요." };
  return saveInquiry(defaultMentor.slug, "project", contact, { stage, topics: [...new Set(topics)], ...(link ? { link } : {}) });
}

/** 멘토 관리: 문의 상태 바꾸기 (새 문의 → 확인함 → 완료, 다시 열기) */
export async function setInquiryStatus(form: FormData) {
  const mentor = findMentor(field(form, "mentor"));
  const id = field(form, "id");
  const status = field(form, "status") as InquiryStatus;
  if (!mentor || !inquiryId.test(id) || !STATUSES.includes(status) || !(await canManageMentor(mentor.slug))) return;
  await getStore()?.updateMentoringInquiry(mentor.slug, id, { status });
  revalidatePath("/mentoring/admin");
}

/** 멘토 관리: 멘토만 보는 메모 저장 */
export async function saveInquiryNote(_state: InquiryState, form: FormData): Promise<InquiryState> {
  const mentor = findMentor(field(form, "mentor"));
  const id = field(form, "id");
  const note = field(form, "note");
  if (!mentor || !inquiryId.test(id) || !(await canManageMentor(mentor.slug))) return { error: "권한이 없습니다." };
  if (note.length > INQUIRY_NOTE_LIMIT) return { error: `메모는 ${INQUIRY_NOTE_LIMIT.toLocaleString("ko-KR")}자까지 저장할 수 있습니다.` };
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." };
  try {
    await store.updateMentoringInquiry(mentor.slug, id, { note });
  } catch {
    return { error: "메모를 저장하지 못했습니다." };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}
