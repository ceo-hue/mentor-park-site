"use client";

import { Orb } from "@/components/ui/Orb";
import { Eclipse } from "@/components/ui/toggles/Marks";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { brandFont, CHANNEL_BACKGROUNDS, CHANNEL_COLORS, CHANNEL_LIMITS, channelCover, emptyChannel, prettyPhone, type ChannelBackground, type ChannelColor, type MentorChannel } from "@/lib/mentoring/channel";
import { removeChannelImage, saveMentorChannel, uploadChannelImage, type ProfileResult } from "./profile-actions";
import { T, Tag } from "../ui";

/**
 * 관리 화면 설정 → '내 채널': 멘토 페이지를 내 채널처럼 꾸미고 연락처를 정한다.
 * 이메일은 새 신청 알림과 참가자 메일의 회신 주소로 쓰이고, 휴대폰은 '보이기'를 켰을 때만 밖에 보인다.
 */

const INPUT = "w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-base leading-snug outline-none focus:border-planet-ink";

export function ChannelEditor({ mentor, name, initial, photo, tableReady }: { mentor: string; name: string; initial: MentorChannel | undefined; photo: string; tableReady: boolean }) {
  const router = useRouter();
  const [c, setC] = useState<MentorChannel>(() => initial ?? emptyChannel());
  const [msg, setMsg] = useState<ProfileResult | null>(null);
  const [pending, start] = useTransition();
  const [uploading, startUpload] = useTransition();
  const file = useRef<HTMLInputElement>(null);
  const set = <K extends keyof MentorChannel>(k: K, v: MentorChannel[K]) => {
    setMsg(null);
    setC((x) => ({ ...x, [k]: v }));
  };
  const cover = channelCover(c);
  const dirty = JSON.stringify(c) !== JSON.stringify(initial ?? emptyChannel());

  function save() {
    start(async () => {
      const r = await saveMentorChannel(mentor, c).catch(() => ({ error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." }) as ProfileResult);
      setMsg(r.ok ? { ok: true } : r);
      if (r.ok) {
        // 서버가 다듬은 모양 그대로 (휴대폰 010-0000-0000 · 이메일 소문자)
        setC((x) => ({ ...x, email: x.email.trim().toLowerCase(), phone: x.phone.trim() ? prettyPhone(x.phone) : "" }));
        router.refresh();
      }
    });
  }

  function pick(f: File | undefined) {
    if (!f) return;
    setMsg(null);
    startUpload(async () => {
      try {
        const form = new FormData();
        form.set("image", await shrink(f), "channel.jpg");
        const r = await uploadChannelImage(mentor, form);
        if (r.ok && r.image) {
          setC((x) => ({ ...x, image: r.image!, background: "image" }));
          router.refresh();
        }
        setMsg(r.ok ? { ok: true } : r);
      } catch {
        setMsg({ error: "그림을 읽지 못했습니다. JPG · PNG 그림으로 다시 올려 주세요." });
      } finally {
        if (file.current) file.current.value = "";
      }
    });
  }

  function removeImage() {
    startUpload(async () => {
      const r = await removeChannelImage(mentor).catch(() => ({ error: "내리지 못했습니다. 잠시 뒤 다시 해 주세요." }) as ProfileResult);
      if (r.ok) {
        setC((x) => ({ ...x, image: "", background: x.background === "image" ? "gradient" : x.background }));
        router.refresh();
      }
      setMsg(r.ok ? { ok: true } : r);
    });
  }

  if (!tableReady) {
    return <p className={`motion-surface p-5 ${T.small} text-mute`}>프로필 저장 표가 아직 없어 채널을 저장할 수 없습니다. Supabase에서 mentor_profiles.sql을 먼저 실행해 주세요.</p>;
  }

  return (
    <div className="grid items-start gap-4 min-[960px]:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* 미리보기: 멘토 페이지 맨 위 커버 */}
      <section aria-label="채널 미리보기" className="motion-surface overflow-hidden min-[960px]:sticky min-[960px]:top-24">
        <div className={`relative flex min-h-40 flex-col justify-end overflow-hidden px-5 pb-4 pt-6 ${cover.holo ? "holo" : ""}`} style={cover.style}>
          {cover.holo && <span aria-hidden="true" className="dots absolute inset-0 opacity-40" />}
          <span className={`relative ${brandFont(c.brand)} text-[clamp(2rem,5vw,3.25rem)] leading-none ${cover.light ? "" : "text-white/95 drop-shadow-[0_6px_18px_rgba(10,20,50,0.35)]"}`}>{c.brand || "PROFILE"}</span>
          {c.tagline && <span className={`relative mt-2 text-sm font-bold ${cover.light ? "" : "text-white/90"}`}>{c.tagline}</span>}
        </div>
        <div className="flex items-center gap-3 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" className="h-14 w-11 rounded-lg object-cover" />
          <div className="min-w-0">
            <p className={T.strong}>{name}</p>
            <p className={`${T.small} text-mute`}>
              {[c.showEmail && c.email, c.showPhone && c.phone].filter(Boolean).join(" · ") || "연락처는 채널에 보이지 않습니다"}
            </p>
          </div>
          <a href={`/mentoring/mentors/${mentor}`} target="_blank" rel="noopener" className="ml-auto inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-ink/15 bg-white px-3 text-[13px] font-bold text-planet-ink hover:border-planet-ink">
            내 채널 보기<Orb small />
          </a>
        </div>
      </section>

      <div className="grid gap-4">
        <section className="motion-surface p-4 sm:p-5">
          <h3 className="flex items-baseline gap-2"><Tag>CONTACT</Tag><span className={T.heading}>내 연락처</span></h3>
          <p className={`mt-1 ${T.small} text-mute`}>새 신청 알림과 참가자 메일의 회신이 이 이메일로 옵니다. 비워 두면 운영 메일로 갑니다.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={`${T.small} font-bold`}>이메일</span>
              <input type="email" inputMode="email" autoComplete="off" value={c.email} maxLength={CHANNEL_LIMITS.email} placeholder="name@example.com" onChange={(e) => set("email", e.target.value)} className={`mt-1 ${INPUT}`} />
            </label>
            <label className="block">
              <span className={`${T.small} font-bold`}>휴대폰</span>
              <input type="tel" inputMode="tel" autoComplete="off" value={c.phone} maxLength={CHANNEL_LIMITS.phone} placeholder="010-1234-5678" onChange={(e) => set("phone", e.target.value)} className={`mt-1 ${INPUT}`} />
            </label>
          </div>
          <fieldset className="mt-3 rounded-xl border border-ink/10 bg-sky-0 p-3">
            <legend className={`px-1 ${T.small} font-bold`}>공개 여부</legend>
            <div className="grid gap-2">
              <label className={`relative flex items-start gap-2 ${T.small} ${c.email ? "" : "opacity-60"}`}>
                <input type="checkbox" checked={c.showEmail} disabled={!c.email} onChange={(e) => set("showEmail", e.target.checked)} className="peer sr-only" />
                <Eclipse open={c.showEmail} size={18} className="mt-0.5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-planet-ink" />
                <span>이메일을 채널 · 명함에 보이기 <b className={c.showEmail ? "text-planet-ink" : "text-mute"}>· {c.showEmail ? "공개" : "비공개"}</b></span>
              </label>
              <label className={`relative flex items-start gap-2 ${T.small} ${c.phone ? "" : "opacity-60"}`}>
                <input type="checkbox" checked={c.showPhone} disabled={!c.phone} onChange={(e) => set("showPhone", e.target.checked)} className="peer sr-only" />
                <Eclipse open={c.showPhone} size={18} className="mt-0.5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-planet-ink" />
                <span>휴대폰을 채널 · 명함 · 참가자 메일에 보이기 <b className={c.showPhone ? "text-planet-ink" : "text-mute"}>· {c.showPhone ? "공개" : "비공개"}</b></span>
              </label>
            </div>
            <p className={`mt-2 ${T.small} text-mute`}>
              개인정보라 처음에는 비공개입니다. 체크하고 저장하면 명함 · 채널에 보이고, 끄면 관리 화면에서만 보입니다. 비공개일 때 명함에는 온에어플래닛 문의 메일이 대신 보입니다.
            </p>
          </fieldset>
        </section>

        <section className="motion-surface p-4 sm:p-5">
          <h3 className="flex items-baseline gap-2"><Tag>BRAND</Tag><span className={T.heading}>채널 이름 · 소개</span></h3>
          <label className="mt-3 block">
            <span className={`${T.small} font-bold`}>채널 이름</span>
            <input value={c.brand} maxLength={CHANNEL_LIMITS.brand} placeholder="예: 선옥 브랜드랩 (비우면 PROFILE)" onChange={(e) => set("brand", e.target.value)} className={`mt-1 ${INPUT}`} />
          </label>
          <label className="mt-3 block">
            <span className={`${T.small} font-bold`}>한 줄 소개</span>
            <input value={c.tagline} maxLength={CHANNEL_LIMITS.tagline} placeholder="예: 소비재 브랜드의 첫 판매까지 함께합니다" onChange={(e) => set("tagline", e.target.value)} className={`mt-1 ${INPUT}`} />
          </label>
        </section>

        <section className="motion-surface p-4 sm:p-5">
          <h3 className="flex items-baseline gap-2"><Tag>LOOK</Tag><span className={T.heading}>대표 색 · 배경</span></h3>
          <fieldset className="mt-3">
            <legend className={`${T.small} font-bold`}>대표 색</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.entries(CHANNEL_COLORS) as [ChannelColor, (typeof CHANNEL_COLORS)[ChannelColor]][]).map(([key, v]) => (
                <label key={key} title={v.label} className={`relative grid h-10 w-10 cursor-pointer place-items-center rounded-full ring-offset-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-planet-ink ${c.color === key ? "ring-2 ring-ink" : ""}`} style={{ background: v.hex }}>
                  <input type="radio" name="channel-color" value={key} checked={c.color === key} onChange={() => set("color", key)} className="sr-only" />
                  <span className="sr-only">{v.label}</span>
                  {c.color === key && <span aria-hidden="true" className="text-sm font-black text-white">✓</span>}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-4">
            <legend className={`${T.small} font-bold`}>배경</legend>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.entries(CHANNEL_BACKGROUNDS) as [ChannelBackground, { label: string }][]).map(([key, v]) => {
                const look = channelCover({ ...c, background: key });
                const off = key === "image" && !c.image;
                return (
                  <label key={key} className={`block cursor-pointer overflow-hidden rounded-xl border-2 ${c.background === key ? "border-ink" : "border-transparent"} ${off ? "cursor-not-allowed opacity-45" : ""} has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-planet-ink`}>
                    <input type="radio" name="channel-bg" value={key} checked={c.background === key} disabled={off} onChange={() => set("background", key)} className="sr-only" />
                    <span aria-hidden="true" className={`block h-12 ${look.holo ? "holo" : ""}`} style={look.style} />
                    <span className="block bg-white px-2 py-1.5 text-xs font-bold">{v.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id={`channel-file-${mentor}`} onChange={(e) => pick(e.target.files?.[0])} />
            <label htmlFor={`channel-file-${mentor}`} aria-disabled={uploading} className={`inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-full border border-planet-ink/30 bg-white px-4 ${T.strong} text-planet-ink hover:border-planet-ink ${uploading ? "pointer-events-none opacity-50" : ""}`}>
              {uploading ? "올리는 중…" : c.image ? "배경 그림 바꾸기" : "배경 그림 올리기"}
            </label>
            {c.image && (
              <button type="button" disabled={uploading} onClick={removeImage} className={`inline-flex min-h-10 items-center rounded-full border border-ink/15 bg-white px-4 ${T.strong} text-mute hover:border-ink hover:text-ink disabled:opacity-50`}>
                그림 내리기
              </button>
            )}
            <span className={`${T.small} text-mute`}>가로로 긴 사진이 잘 어울립니다. 올리면 바로 저장됩니다.</span>
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={pending || !dirty} className={`inline-flex min-h-11 items-center rounded-full bg-planet-ink px-6 ${T.strong} text-white hover:brightness-110 disabled:opacity-50`}>
            {pending ? "저장하는 중…" : "채널 저장"}
          </button>
          <p role="status" className={`${T.small} ${msg?.error ? "font-bold text-[#a3341c]" : "text-mute"}`}>
            {msg?.error ?? (msg?.ok ? "저장했습니다. 내 채널과 메일에 바로 반영됩니다." : dirty ? "바꾼 내용이 아직 저장되지 않았습니다." : "")}
          </p>
        </div>
      </div>
    </div>
  );
}

/** 긴 변 1800px 안쪽 JPG로 줄인다 (880KB 안에 들 때까지 화질을 낮춘다) */
async function shrink(f: File): Promise<Blob> {
  const bitmap = await createImageBitmap(f);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  let blob: Blob | null = null;
  for (const q of [0.86, 0.78, 0.68, 0.58, 0.5]) {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", q));
    if (blob && blob.size <= 880_000) return blob;
  }
  if (!blob) throw new Error("no blob");
  return blob;
}
