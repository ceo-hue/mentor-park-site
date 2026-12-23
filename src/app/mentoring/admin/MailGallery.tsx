"use client";

import { Satellite } from "@/components/ui/toggles/Satellite";
import { useState } from "react";
import type { MailSample } from "@/lib/mentoring/mail";

const TYPES: { type: MailSample["type"]; label: string; hint: string }[] = [
  { type: "guide", label: "안내형", hint: "멘티·기관에게 보내는 예약·진행 안내. 매칭 멘토 카드가 붙습니다." },
  { type: "news", label: "소식형", hint: "고객 메일(웹진·프로필·제안서·링크). 광고성은 제목에 (광고), 아래에 수신거부가 붙습니다." },
  { type: "network", label: "네트워크형", hint: "PMF 인터뷰 네트워크 참여자에게 보내는 메일." },
  { type: "account", label: "기업 화면형", hint: "기업이 기업 화면에 들어갈 때 받는 로그인 링크." },
  { type: "internal", label: "내부 알림형", hint: "멘토에게 오는 새 신청·문의 알림. 머리 띠가 작습니다." },
];

/** 설정 탭: 메일 견본 (모든 메일이 같은 틀을 쓰는지 한눈에 본다) */
export function MailGallery({ samples }: { samples: MailSample[] }) {
  const [id, setId] = useState(samples[0]?.id ?? "");
  const current = samples.find((s) => s.id === id) ?? samples[0];
  if (!current) return null;
  const type = TYPES.find((t) => t.type === current.type);
  return (
    <div className="motion-surface min-w-0 p-4 sm:p-5 min-[840px]:col-span-2">
      <h2 className="text-lg font-black">메일 견본</h2>
      <p className="mt-1 text-sm text-mute">모든 메일은 같은 머리·꼬리 띠와 글자 체계를 씁니다. 예시 값으로 그린 모양이며, 보내지 않습니다.</p>
      <div className="mt-4 grid gap-4 min-[840px]:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="메일 견본 목록" data-fx="none" className="relative grid content-start gap-3">
          {TYPES.map((t) => {
            const list = samples.filter((s) => s.type === t.type);
            if (!list.length) return null;
            return (
              <div key={t.type}>
                <p className="text-xs font-black text-mute">{t.label}</p>
                <div className="mt-1 flex flex-wrap gap-1.5 min-[840px]:grid">
                  {list.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setId(s.id)}
                      aria-pressed={s.id === current.id}
                      className={`rounded-xl border px-3 py-1.5 text-left text-sm font-bold ${s.id === current.id ? "border-planet-ink bg-planet-ink text-white" : "border-ink/15 bg-white hover:border-ink/40"}`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          <Satellite at={current.id} track tone="#f5a524" />
        </nav>
        <div className="min-w-0">
          <div className="rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm">
            <p className="truncate"><span className="font-black text-mute">제목 </span><span className="font-bold">{current.subject}</span></p>
            {type && <p className="mt-0.5 text-xs text-mute">{type.label} · {type.hint}</p>}
          </div>
          <iframe title={`메일 견본: ${current.label}`} srcDoc={current.html} sandbox="" className="mt-2 h-[900px] w-full rounded-xl bg-[#eef3ff]" />
        </div>
      </div>
    </div>
  );
}
