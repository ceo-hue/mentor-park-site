"use server";

import { projectMode, recommend } from "@/lib/mentoring/project-match";
import { publicExperts } from "@/lib/mentoring/project-pool";
import { optionalIssue } from "@/lib/legal";

import { ownerOf } from "@/lib/mentoring/member-plaza";
import { currentMember, memberSession } from "@/lib/mentoring/member";
import { MENTOR_CLOSED, mentorClosed } from "@/lib/site/mentor-closed";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { pushToMentor } from "@/lib/mentoring/push";
import { defaultMentor, findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import {
  INQUIRY_LINK_LIMIT,
  INQUIRY_NOTE_LIMIT,
  PROJECT_STAGES,
  PROJECT_TOPICS,
  type InquiryDetails,
  type InquiryKind,
  type InquiryStatus,
} from "@/lib/mentoring/inquiries";
import { mentorInboxUrl } from "@/lib/mentoring/inbox-link";
import { mailEnabled, mailInquiryReceived, mailNewInquiry } from "@/lib/mentoring/mail";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { formField, inquiryId, readContact } from "@/lib/mentoring/inquiry-form";

type InquiryState = { error?: string; ok?: boolean; linked?: boolean };

const STATUSES: InquiryStatus[] = ["requested", "reviewed", "done"];
const field = formField;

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
    // 본인 이메일로 가는 알림이면 버튼을 누르는 대로 로그인되어 문의함이 열린다
        const adminUrl = await mentorInboxUrl(mentor);
    // 멘토 채널 이메일(관리 화면에서 정한 값)로 보내도록 최신 프로필을 먼저 읽는다
        await mentorsReady();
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
  if(kind==="project") revalidatePath("/mentoring/site");
  return { ok: true };
}

/** 멘토 카드의 멘토링 요청 */
export async function submitMentoringInquiry(mentorSlug: string, _state: InquiryState, form: FormData): Promise<InquiryState> {
  if (!(await currentMember())) return { error: "상담을 신청하려면 로그인해 주세요." };
  const mentor = findMentor(mentorSlug);
  if (!mentor) return { error: "멘토 목록에서 요청 화면을 다시 열어 주세요." };
  if (await mentorClosed(mentor.slug)) return { error: MENTOR_CLOSED };
  const optionalError = optionalIssue(form,"mentor");
  if (optionalError) return optionalError;
  const contact = readContact(form);
  if ("error" in contact) return { error: contact.error };
  return saveInquiry(mentor.slug, "mentoring", contact, null);
}

/** 사이트의 프로젝트 문의 (온에어플래닛 대표 멘토에게) */
export async function submitProjectInquiry(_state: InquiryState, form: FormData): Promise<InquiryState> {
  const optionalError = optionalIssue(form,"project");
  if (optionalError) return optionalError;
  const contact = readContact(form);
  if ("error" in contact) return { error: contact.error };
  const stage = field(form, "stage");
  if (!(PROJECT_STAGES as readonly string[]).includes(stage)) return { error: "현재 단계를 골라 주세요." };
  const mode = projectMode(field(form,"mode"));
  if (!mode || form.getAll("mode").length!==1) return {error:"협업 방식을 하나 선택해 주세요."};
  const topics = [...new Set(form.getAll("topics").map(String))];
  if (topics.some(t=>!(PROJECT_TOPICS as readonly string[]).includes(t))) return {error:"관심 분야를 다시 선택해 주세요."};
  if (!topics.length) return { error: "관심 분야를 하나 이상 골라 주세요." };
  const link = field(form, "link");
  if (link && (link.length > INQUIRY_LINK_LIMIT || !/^https?:\/\/\S+$/i.test(link))) return { error: "참고 링크는 http:// 또는 https://로 시작하는 주소로 입력해 주세요." };
  const [experts,session]=await Promise.all([publicExperts(),memberSession()]);
  const recommendations=recommend(experts,topics,mode).map(p=>p.expert.slug);
  const result=await saveInquiry(defaultMentor.slug, "project", contact, {
    stage, topics, mode, recommendations, ...(link ? { link } : {}),
    ...(session ? { requester: ownerOf(session.identity) } : {}),
  });
  return {...result, linked:!!session};
}

/** 멘토 관리: 문의 상태 바꾸기 (새 문의 → 확인함 → 완료, 다시 열기) */
export async function setInquiryStatus(form: FormData) {
  const mentor = findMentor(field(form, "mentor"));
  const id = field(form, "id");
  const status = field(form, "status") as InquiryStatus;
  if (!mentor || !inquiryId.test(id) || !STATUSES.includes(status) || !(await canManageMentor(mentor.slug))) return;
  await getStore()?.updateMentoringInquiry(mentor.slug, id, { status });
  revalidatePath("/mentoring/site");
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
