"use client";

import { Orb } from "@/components/ui/Orb";
import { Saturn } from "@/components/ui/toggles/Marks";
import { useEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ProfileData, ProfileRecord } from "@/lib/mentoring/profileData";
import { resetMentorProfile, saveMentorPhoto, saveMentorProfile, type ProfileResult } from "./profile-actions";
import { Pill, SectionLabel, T, Tag } from "../ui";
import { CameraButton } from "./CameraButton";

/**
 * 관리 화면 '프로필' 탭: 멘토 프로필 페이지·메일·제안서에 보이는 내용을 직접 고친다.
 * 저장하면 바로 반영된다 (코드 수정·배포 없이). 되돌리기는 사이트 코드에 적힌 기본 프로필로.
 */

const INPUT = "w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-base leading-snug outline-none focus:border-planet-ink";
const SMALL_BTN = "inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-3.5 text-[13px] font-bold text-mute hover:border-ink hover:text-ink disabled:opacity-40";

/** w: 넓은 화면에서 칸 너비 비율 (기본 1) */
type Field<R> = { key: keyof R & string; label: string; placeholder?: string; w?: number };

const ICON_BTN = "grid h-8 w-8 place-items-center rounded-lg text-mute hover:bg-sky-1 hover:text-ink disabled:opacity-30";

/** 줄 목록 편집: 줄마다 입력칸들과 위·아래·삭제 */
function Rows<R extends object>({ items, fields, blank, onChange, add }: { items: R[]; fields: Field<R>[]; blank: R; onChange: (next: R[]) => void; add: string }) {
  const set = (i: number, key: keyof R, value: string) => onChange(items.map((x, j) => (j === i ? { ...x, [key]: value } : x)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const cols = fields.map((f) => `minmax(0,${f.w ?? 1}fr)`).join(" ");
  return (
    <div className="space-y-2">
      {items.map((row, i) => (
        <div key={i} className="flex items-start gap-2 rounded-2xl border border-ink/10 bg-white px-3 py-2.5">
          <span className={`${T.caption} w-5 shrink-0 pt-8 text-right text-mute`}>{i + 1}</span>
          <div style={{ "--cols": cols } as CSSProperties} className="grid min-w-0 flex-1 gap-2 sm:[grid-template-columns:var(--cols)]">
            {fields.map((f) => (
              <label key={f.key} className="block min-w-0">
                <span className={`${T.caption} text-mute`}>{f.label}</span>
                <input value={String(row[f.key] ?? "")} placeholder={f.placeholder} title={String(row[f.key] ?? "")} onChange={(e) => set(i, f.key, e.target.value)} className={`mt-1 ${INPUT}`} />
              </label>
            ))}
          </div>
          <div className="flex shrink-0 gap-0.5 pt-6">
            <button type="button" aria-label={`${i + 1}번째 줄 위로`} disabled={i === 0} onClick={() => move(i, -1)} className={ICON_BTN}>↑</button>
            <button type="button" aria-label={`${i + 1}번째 줄 아래로`} disabled={i === items.length - 1} onClick={() => move(i, 1)} className={ICON_BTN}>↓</button>
            <button type="button" aria-label={`${i + 1}번째 줄 삭제`} onClick={() => onChange(items.filter((_, j) => j !== i))} className={`${ICON_BTN} hover:bg-[#fdecec] hover:text-[#b33d3d]`}>×</button>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...items, { ...blank }])} className={SMALL_BTN}>+ {add}</button>
    </div>
  );
}

/** 접는 묶음: 영문 제목 + 한글 안내 + 줄 수 */
function Group({ en, ko, count, open, children }: { en: string; ko: string; count?: number; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="motion-surface group min-w-0 p-4 sm:p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <SectionLabel en={en} ko={ko} aside={null} />
        <span className="flex items-center gap-2">
          {count !== undefined && <Pill>{count}줄</Pill>}
          <Saturn size={22} />
        </span>
      </summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}

function Text({ label, value, onChange, placeholder, area }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; area?: boolean }) {
  return (
    <label className="block">
      <span className={`${T.caption} text-mute`}>{label}</span>
      {area ? (
        <textarea value={value} rows={3} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={`mt-1 ${INPUT} resize-y`} />
      ) : (
        <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={`mt-1 ${INPUT}`} />
      )}
    </label>
  );
}

/** 올린 사진을 프로필 크기(600×800, 3:4)로 잘라 JPEG로 줄인다. 얼굴이 잘리지 않게 위쪽을 조금 더 남긴다 */
async function shrinkPhoto(file: File) {
  const img = await createImageBitmap(file);
  const W = 600;
  const H = 800;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const s = Math.max(W / img.width, H / img.height);
  const w = img.width * s;
  const h = img.height * s;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, (W - w) / 2, (H - h) * 0.3, w, h);
  img.close();
  return canvas.toDataURL("image/jpeg", 0.86);
}

/** 활동 이력의 날짜가 바뀌면 연도(목록을 나누는 기준)도 날짜에서 다시 읽는다 */
const withYears = (list: ProfileRecord[]) => list.map((r) => ({ ...r, year: Number(r.date.match(/(19|20)\d{2}/)?.[0]) || null }));

export function ProfileEditor({
  mentor,
  initial,
  defaults,
  custom,
  photo,
  customPhoto,
  tableReady,
}: {
  mentor: string;
  initial: ProfileData;
  defaults: ProfileData;
  custom: boolean;
  photo: string;
  customPhoto: boolean;
  tableReady: boolean;
}) {
  const router = useRouter();
  const [d, setD] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [result, setResult] = useState<ProfileResult & { what?: string }>({});
  const [pending, start] = useTransition();
  const [photoView, setPhotoView] = useState(photo);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = useMemo(() => JSON.stringify(d) !== JSON.stringify(saved), [d, saved]);
  const set = <K extends keyof ProfileData>(key: K, value: ProfileData[K]) => setD((x) => ({ ...x, [key]: value }));

  // 저장하지 않고 떠나려 하면 묻는다
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = () =>
    start(async () => {
      const r = await saveMentorProfile(mentor, d);
      setResult({ ...r, what: "profile" });
      if (r.ok) {
        setSaved(d);
        router.refresh();
      }
    });
  const reset = () => {
    if (!confirm("고친 내용을 모두 지우고 처음 프로필로 되돌릴까요? 사진은 그대로 둡니다.")) return;
    start(async () => {
      const r = await resetMentorProfile(mentor);
      setResult({ ...r, what: "reset" });
      if (r.ok) {
        setD(defaults);
        setSaved(defaults);
        router.refresh();
      }
    });
  };
  const uploadPhoto = (file: File | undefined) => {
    if (!file) return;
    start(async () => {
      let data: string;
      try {
        data = await shrinkPhoto(file);
      } catch {
        setResult({ error: "이 사진은 열 수 없습니다. JPG·PNG 사진으로 올려 주세요.", what: "photo" });
        return;
      }
      const r = await saveMentorPhoto(mentor, data);
      setResult({ ...r, what: "photo" });
      if (r.ok) {
        setPhotoView(data);
        router.refresh();
      }
    });
  };
  const resetPhoto = () => {
    if (!confirm("올린 사진을 지우고 처음 사진으로 되돌릴까요?")) return;
    start(async () => {
      const r = await saveMentorPhoto(mentor, null);
      setResult({ ...r, what: "photo" });
      if (r.ok) {
        setPhotoView("/mentoring/photo.jpg");
        router.refresh();
      }
    });
  };

  const message = result.error ? (
    <p role="alert" className={`${T.small} text-[#b33d3d]`}>{result.error}</p>
  ) : result.ok ? (
    <p role="status" className={`${T.small} text-planet-ink`}>{result.what === "photo" ? "사진을 바꿨습니다." : result.what === "reset" ? "처음 프로필로 되돌렸습니다." : "저장했습니다. 프로필 페이지와 메일에 바로 반영됩니다."}</p>
  ) : null;

  return (
    <section aria-label="멘토 프로필 편집" className="space-y-4 pb-28">
      {!tableReady && (
        <div className="motion-surface border-[#e8c97a] bg-[#fff8e6] p-4">
          <p className={T.strong}>아직 저장할 수 없습니다</p>
          <p className={`mt-1 ${T.small} text-mute`}>Supabase SQL Editor에서 <b>supabase/mentor_profiles.sql</b>을 한 번 실행하면 저장할 수 있습니다. 지금은 사이트 코드에 적힌 프로필이 보입니다.</p>
        </div>
      )}

      {/* 머리: 상태와 바로가기 */}
      <div className="motion-surface flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Tag>PROFILE</Tag>
          <span className={`${T.small} text-mute`}>프로필 페이지 · 메일의 멘토 카드 · 제안서에 함께 보입니다</span>
          <Pill tone={custom ? "blue" : "soft"}>{custom ? "직접 고친 프로필" : "처음 프로필"}</Pill>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/mentoring/mentors/${mentor}`} target="_blank" rel="noopener" className={SMALL_BTN}>프로필 페이지 보기<Orb small /></a>
          {custom && <button type="button" onClick={reset} disabled={pending || !tableReady} className={SMALL_BTN}>처음 프로필로 되돌리기</button>}
        </div>
      </div>

      <div className="grid items-start gap-4 min-[900px]:grid-cols-[220px_1fr]">
        {/* 사진 */}
        <div className="motion-surface p-4 sm:p-5">
          <SectionLabel en="PHOTO" ko="사진" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoView} alt="멘토 사진" width={600} height={800} className="mt-4 aspect-[3/4] w-full max-w-[220px] rounded-2xl object-cover" />
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { uploadPhoto(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={pending || !tableReady} className={SMALL_BTN}>사진 바꾸기</button>
            <CameraButton label="사진 찍기" facing="user" onPhoto={uploadPhoto} disabled={pending || !tableReady} className={SMALL_BTN} />
            {customPhoto && <button type="button" onClick={resetPhoto} disabled={pending} className={SMALL_BTN}>처음 사진으로</button>}
          </div>
          <p className={`mt-2 ${T.caption} text-mute`}>세로 3:4로 맞춰 줄여서 저장합니다. 올리면 바로 바뀝니다.</p>
        </div>

        {/* 기본 정보 */}
        <div className="motion-surface p-4 sm:p-5">
          <SectionLabel en="BASIC" ko="기본 정보" />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Text label="이름" value={d.name} onChange={(v) => set("name", v)} />
            <Text label="한자" value={d.hanja} onChange={(v) => set("hanja", v)} />
            <Text label="영문 이름" value={d.en} onChange={(v) => set("en", v)} />
          </div>
          <div className="mt-3 grid gap-3">
            <Text label="직함 (이름 아래 한 줄)" value={d.title} onChange={(v) => set("title", v)} />
            <Text label="소개" area value={d.summary} onChange={(v) => set("summary", v)} />
            <Text label="연구·추가 소개 (비우면 안 보입니다)" area value={d.research} onChange={(v) => set("research", v)} />
          </div>
        </div>
      </div>

      <Group en="CONTACT" ko="연락처 · 회사" count={d.info.length} open>
        <p className={`mb-3 ${T.small} text-mute`}>이름 칸이 &lsquo;전화&rsquo;인 번호는 메일 속 멘토 카드의 연락처로도 쓰입니다.</p>
        <Rows items={d.info} onChange={(v) => set("info", v)} add="연락처 추가" blank={{ label: "", value: "" }} fields={[{ key: "label", label: "이름", placeholder: "예: 전화" }, { key: "value", label: "내용", placeholder: "예: 010-0000-0000", w: 2.5 }]} />
      </Group>

      <Group en="SNS" ko="SNS 채널" count={(d.sns ?? []).length}>
        <p className={`mb-3 ${T.small} text-mute`}>채널 주소를 넣으면 프로필 연락처 아래에 아이콘으로 보입니다. 인스타그램·유튜브·블로그·링크드인·페이스북·카카오톡 채널·스레드·X는 주소를 보고 아이콘을 자동으로 고릅니다.</p>
        <Rows items={d.sns ?? []} onChange={(v) => set("sns", v)} add="SNS 추가" blank={{ url: "" }} fields={[{ key: "url", label: "주소", placeholder: "예: https://www.instagram.com/아이디" }]} />
      </Group>

      <Group en="CAREER" ko="경력" count={d.career.length}>
        <Rows items={d.career} onChange={(v) => set("career", v)} add="경력 추가" blank={{ period: "", org: "", duty: "", pos: "" }} fields={[{ key: "period", label: "기간", placeholder: "2022.05 ~ 현재", w: 1.4 }, { key: "org", label: "회사", w: 1.3 }, { key: "duty", label: "업무", w: 1.3 }, { key: "pos", label: "직책", w: 0.8 }]} />
      </Group>

      <Group en="STARTUPS" ko="창업 이력" count={d.startups.length}>
        <Rows items={d.startups} onChange={(v) => set("startups", v)} add="창업 이력 추가" blank={{ org: "", role: "", period: "", field: "" }} fields={[{ key: "org", label: "회사" }, { key: "role", label: "역할", w: 1.3 }, { key: "period", label: "기간", w: 1.4 }, { key: "field", label: "분야", w: 1.2 }]} />
      </Group>

      <Group en="EDUCATION" ko="학력 · 자격" count={d.education.length}>
        <Rows items={d.education} onChange={(v) => set("education", v)} add="학력·자격 추가" blank={{ period: "", name: "", note: "" }} fields={[{ key: "period", label: "기간·날짜", w: 1.1 }, { key: "name", label: "이름", w: 1.6 }, { key: "note", label: "비고" }]} />
      </Group>

      <Group en="POOLS" ko="전문가 풀" count={d.pools.length}>
        <Rows items={d.pools} onChange={(v) => set("pools", v)} add="전문가 풀 추가" blank={{ period: "", org: "", role: "" }} fields={[{ key: "period", label: "기간" }, { key: "org", label: "기관", w: 1.2 }, { key: "role", label: "내용", w: 1.6 }]} />
      </Group>

      <Group en="VIDEOS" ko="강의 영상" count={d.videos.length}>
        <p className={`mb-3 ${T.small} text-mute`}>유튜브 주소면 미리보기 사진을 자동으로 붙입니다.</p>
        <Rows items={d.videos} onChange={(v) => set("videos", v)} add="강의 영상 추가" blank={{ channel: "", topic: "", note: "", url: "", image: "" }} fields={[{ key: "channel", label: "채널" }, { key: "topic", label: "강의 제목", w: 1.6 }, { key: "note", label: "비고", placeholder: "2023년 · 14차시", w: 0.9 }, { key: "url", label: "주소", placeholder: "https://", w: 1.2 }]} />
      </Group>

      <Group en="MENTORING" ko="기관 멘토링 이력" count={d.records.mentoring.length}>
        <Rows items={d.records.mentoring} onChange={(v) => set("records", { ...d.records, mentoring: withYears(v) })} add="멘토링 이력 추가" blank={{ date: "", year: null, org: "", program: "", role: "", url: "" }} fields={[{ key: "date", label: "날짜", placeholder: "2026.07", w: 0.7 }, { key: "org", label: "기관", w: 1.2 }, { key: "program", label: "프로그램", w: 1.7 }, { key: "role", label: "역할", w: 1.1 }]} />
      </Group>

      <Group en="LECTURES" ko="강의 이력" count={d.records.lecture.length}>
        <Rows items={d.records.lecture} onChange={(v) => set("records", { ...d.records, lecture: withYears(v) })} add="강의 이력 추가" blank={{ date: "", year: null, org: "", program: "", role: "", url: "" }} fields={[{ key: "date", label: "날짜", placeholder: "2026.11", w: 0.7 }, { key: "org", label: "기관", w: 1.2 }, { key: "program", label: "프로그램", w: 1.7 }, { key: "role", label: "역할", w: 1.1 }]} />
      </Group>

      {/* 저장 줄: 화면 아래에 붙어 있다 */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/10 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 md:px-8">
          <div className="min-w-0">{message ?? <p className={`${T.small} text-mute`}>{dirty ? "저장하지 않은 변경이 있습니다." : "변경 없음"}</p>}</div>
          <div className="flex gap-2">
            {dirty && <button type="button" onClick={() => setD(saved)} disabled={pending} className={SMALL_BTN}>변경 취소</button>}
            <button type="button" onClick={save} disabled={pending || !dirty || !tableReady} className={`rounded-full bg-gradient-to-r from-[#3a74e0] to-[#5a63e6] px-6 py-2.5 text-white disabled:opacity-40 ${T.strong}`}>
              {pending ? "저장 중…" : "프로필 저장"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
