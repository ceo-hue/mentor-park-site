"use server";

import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { canManageMentor, siteAdminAccess } from "@/lib/mentoring/auth";
import { cleanChannel, type MentorChannel } from "@/lib/mentoring/channel";
import { cleanProfile, profileOf } from "@/lib/mentoring/profileData";
import { defaultProfile } from "@/lib/mentoring/profiles";
import { imageMime, POSTER_MAX } from "@/lib/site/poster";
import { channelImageKey } from "@/lib/site/overrides";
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

/** 지금 저장된 채널 (프로필 글을 저장·되돌릴 때 채널은 그대로 둔다) */
async function currentChannel(mentor: string): Promise<MentorChannel | undefined> {
  await mentorsReady(true);
  return findMentor(mentor)?.channel;
}

export async function saveMentorProfile(mentor: string, raw: unknown): Promise<ProfileResult> {
  const data = cleanProfile(raw);
  if (!data.name) return { error: "이름을 적어 주세요." };
  if (!data.title) return { error: "직함을 적어 주세요." };
  const store = getStore();
  if (!store) return TRY_AGAIN;
  return run(mentor, async () => {
    const channel = await currentChannel(mentor);
    const { channel: _drop, ...rest } = data;
    await store.saveProfile(mentor, channel ? { ...rest, channel } : rest);
  });
}

export async function resetMentorProfile(mentor: string): Promise<ProfileResult> {
  const store = getStore();
  if (!store) return TRY_AGAIN;
  return run(mentor, async () => {
    const channel = await currentChannel(mentor);
    const base = defaultProfile(mentor);
    // 채널이 있으면 글만 기본값으로 되돌리고 채널은 남긴다
    await store.saveProfile(mentor, channel && base ? { ...base, channel } : null);
  });
}

/**
 * 관리 화면 '내 채널': 채널 이름 · 색 · 배경 · 연락처. 프로필 글은 그대로 둔다.
 * 연락처 공개(보이기)는 개인정보라 운영자(사이트 관리자)만 바꾼다. 멘토가 저장하면 지금 공개 상태를 그대로 둔다.
 */
export async function saveMentorChannel(mentor: string, raw: unknown): Promise<ProfileResult> {
  const { channel, error } = cleanChannel(raw, mentor);
  if (error) return { error };
  const store = getStore();
  if (!store) return TRY_AGAIN;
  const operator = Boolean(await siteAdminAccess());
  return run(mentor, async () => {
    await mentorsReady(true);
    const now = findMentor(mentor);
    if (!now) return;
    // 그림은 올리기 · 내리기에서만 바꾼다 (화면이 오래된 주소를 보내도 지금 그림을 지킨다)
    const image = now.channel?.image ?? "";
    const keep = now.channel;
    const showEmail = operator ? channel.showEmail : Boolean(keep?.showEmail && channel.email);
    const showPhone = operator ? channel.showPhone : Boolean(keep?.showPhone && channel.phone);
    const next: MentorChannel = { ...channel, showEmail, showPhone, image, background: channel.background === "image" && !image ? "holo" : channel.background };
    await store.saveProfile(mentor, cleanProfile({ ...profileOf(now), channel: next }));
  });
}

/** 채널 배경 그림 올리기: 화면에서 줄여 보낸 JPG · PNG · WEBP. 올리면 배경이 '올린 그림'으로 바뀐다 */
export async function uploadChannelImage(mentor: string, form: FormData): Promise<ProfileResult & { image?: string }> {
  const file = form.get("image");
  if (!(file instanceof File) || !file.size) return { error: "올릴 그림을 골라 주세요." };
  if (file.size > POSTER_MAX) return { error: "그림이 너무 큽니다. 더 작은 그림으로 올려 주세요." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = imageMime(bytes);
  if (!mime) return { error: "JPG · PNG · WEBP 그림만 올릴 수 있습니다." };
  const store = getStore();
  if (!store) return TRY_AGAIN;
  const at = new Date().toISOString();
  const image = `/mentoring/mentors/${mentor}/channel-bg?v=${Date.parse(at).toString(36)}`;
  const res = await run(mentor, async () => {
    await store.saveSiteOverride("mentor", channelImageKey(mentor), { image: { mime, data: Buffer.from(bytes).toString("base64"), size: bytes.length, at } });
    await mentorsReady(true);
    const now = findMentor(mentor);
    if (!now) return;
    const base = now.channel ?? cleanChannel({}, mentor).channel;
    await store.saveProfile(mentor, cleanProfile({ ...profileOf(now), channel: { ...base, image, background: "image" } }));
  });
  return res.ok ? { ...res, image } : res;
}

/** 채널 배경 그림 내리기: 배경은 대표 색 그라데이션으로 */
export async function removeChannelImage(mentor: string): Promise<ProfileResult> {
  const store = getStore();
  if (!store) return TRY_AGAIN;
  return run(mentor, async () => {
    await store.saveSiteOverride("mentor", channelImageKey(mentor), null);
    await mentorsReady(true);
    const now = findMentor(mentor);
    if (!now?.channel) return;
    await store.saveProfile(mentor, cleanProfile({ ...profileOf(now), channel: { ...now.channel, image: "", background: now.channel.background === "image" ? "gradient" : now.channel.background } }));
  });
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
