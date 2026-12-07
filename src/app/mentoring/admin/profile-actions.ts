"use server";

import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { cleanProfile, profileOf } from "@/lib/mentoring/profileData";
import { sameRecord, type RecordDraft, type RecordKind } from "@/lib/mentoring/records";
import { getStore, mentorsReady, missingTable } from "@/lib/mentoring/store";

/** 관리 화면 '프로필' 탭: 프로필 글과 사진 저장 */

export type ProfileResult = { ok?: boolean; error?: string };

const DENIED = { error: "권한이 없습니다. 다시 로그인해 주세요." };
const NO_TABLE = { error: "프로필 저장 표가 아직 없습니다. Supabase에서 mentor_profiles.sql을 먼저 실행해 주세요." };
const TRY_AGAIN = { error: "저장하지 못했습니다. 잠시 후 다시 해 주세요." };
/** 사진은 화면에서 줄여서 보낸다 (가로 600 · JPEG). 그래도 너무 크면 받지 않는다 */
const MAX_PHOTO = 1_400_000;

async function run(mentor: string, work: () => Promise<void>): Promise<ProfileResult> {
  if (!findMentor(mentor) || !(await canManageMentor(mentor))) return DENIED;
  try {
    await work();
  } catch (e) {
    if (missingTable(e)) return NO_TABLE;
    console.error("[mentor profile]", e);
    return TRY_AGAIN;
  }
  // 바로 다시 읽어 이 서버의 화면·메일이 새 프로필을 쓰게 한다
  await mentorsReady(true);
  revalidatePath("/mentoring", "layout");
  return { ok: true };
}

export async function saveMentorProfile(mentor: string, raw: unknown): Promise<ProfileResult> {
  const data = cleanProfile(raw);
  if (!data.name) return { error: "이름을 적어 주세요." };
  if (!data.title) return { error: "직함을 적어 주세요." };
  const store = getStore();
  if (!store) return TRY_AGAIN;
  return run(mentor, () => store.saveProfile(mentor, data));
}

export async function resetMentorProfile(mentor: string): Promise<ProfileResult> {
  const store = getStore();
  if (!store) return TRY_AGAIN;
  return run(mentor, () => store.saveProfile(mentor, null));
}

export async function saveMentorPhoto(mentor: string, photo: string | null): Promise<ProfileResult> {
  if (photo !== null && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > MAX_PHOTO)) {
    return { error: "사진을 읽지 못했습니다. JPG·PNG 사진으로 다시 올려 주세요." };
  }
  const store = getStore();
  if (!store) return TRY_AGAIN;
  return run(mentor, () => store.saveProfilePhoto(mentor, photo));
}

/**
 * 프로젝트·개인 일정에서 '이력에 올리기': 프로필의 기관 멘토링 이력 또는 강의 이력에 한 줄을 더한다.
 * 프로필 탭에서 고친 다른 내용은 그대로 둔다. 같은 기관·프로그램·날짜가 이미 있으면 더하지 않는다.
 */
export async function addProfileRecord(mentor: string, kind: RecordKind, draft: RecordDraft): Promise<ProfileResult> {
  if (kind !== "mentoring" && kind !== "lecture") return { error: "이력 종류를 골라 주세요." };
  const one = cleanProfile({ records: { [kind]: [draft] } }).records[kind][0];
  if (!one) return { error: "기관과 프로그램 이름을 적어 주세요." };
  if (!one.date) return { error: "날짜를 적어 주세요. (예: 2026.11)" };
  const base = findMentor(mentor);
  if (!base || !(await canManageMentor(mentor))) return DENIED;
  const store = getStore();
  if (!store) return TRY_AGAIN;
  return run(mentor, async () => {
    // 저장된 최신 프로필에 더한다 (다른 서버가 바꾼 내용을 덮지 않게 먼저 다시 읽는다)
    await mentorsReady(true);
    const data = profileOf(findMentor(mentor) ?? base);
    if (data.records[kind].some((r) => sameRecord(r, one))) return;
    data.records[kind] = [one, ...data.records[kind]];
    await store.saveProfile(mentor, cleanProfile(data));
  });
}
