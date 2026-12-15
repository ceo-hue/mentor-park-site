"use client";

import { useState } from "react";
import { resources } from "@/motion/content";
import { Modal } from "@/components/ui/Modal";

type Video = (typeof resources.videos)[number];

/** 사업계획서 강의 영상과 PSST 요약: 홈에서 옮겨 온 교육 자료 */
export default function Lectures() {
  const [playing, setPlaying] = useState<Video | null>(null);
  return (
    <section id="lectures" aria-labelledby="lectures-title" className="scroll-mt-24 border-t border-[#aecbff2b] py-14 text-white">
      <p className="font-mono text-[11px] tracking-[0.25em] text-[#ffd5a3]">LECTURES</p>
      <h2 id="lectures-title" className="mt-2 text-2xl font-black md:text-3xl">{resources.videosTitle}</h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {resources.videos.map((v) => {
          const thumb = v.thumbnail ?? (v.type === "youtube" ? `https://img.youtube.com/vi/${v.id}/hqdefault.jpg` : null);
          const body = (
            <>
              <span className="relative block aspect-video overflow-hidden rounded-xl bg-[#101a33]">
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src="/brand/wordmark-ko.svg" alt="" className="absolute left-1/2 top-1/2 h-1/2 -translate-x-1/2 -translate-y-1/2 brightness-0 invert" />
                )}
                <span className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-xs text-[#060b18] shadow" aria-hidden="true">
                  {v.type === "youtube" ? "▶" : "↗"}
                </span>
              </span>
              <span className="mt-3 block font-bold leading-snug">{v.title}</span>
              <span className="mt-1 block text-xs text-[#b0bfd9]">{v.provider}</span>
              {"detail" in v && v.detail && <span className="mt-2 block text-xs leading-relaxed text-[#b0bfd9]">{v.detail}</span>}
            </>
          );
          return (
            <div key={v.id} className="rounded-2xl border border-[#aecbff2b] bg-white/[.04] p-3">
              {v.type === "youtube" ? (
                <button type="button" onClick={() => setPlaying(v)} className="group block w-full cursor-pointer text-left" aria-label={`${v.title} 영상 재생`}>
                  {body}
                </button>
              ) : (
                <a href={v.url} target="_blank" rel="noopener noreferrer" className="group block" aria-label={`${v.title} (새 창)`}>
                  {body}
                </a>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-8 rounded-[1.75rem] border border-[#aecbff2b] bg-[#0b1530] p-6 md:p-8">
        <p className="font-mono text-[11px] tracking-[0.25em] text-[#ffd5a3]">BUSINESS PLAN · PSST</p>
        <h3 className="mt-2 text-2xl font-black">{resources.businessPlan.title}</h3>
        <p className="mt-2 text-white/75">{resources.businessPlan.summary}</p>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {resources.businessPlan.points.map((p, i) => (
            <li key={p} className="rounded-2xl border border-white/15 bg-white/5 p-4 text-sm leading-relaxed text-white/85">
              <span className="mb-2 block font-display text-3xl text-[#ffd5a3]">0{i + 1}</span>
              {p}
            </li>
          ))}
        </ol>
        <a href={resources.businessPlan.source.url} target="_blank" rel="noopener noreferrer" className="mt-5 inline-block text-sm font-semibold underline underline-offset-4">
          참고 · {resources.businessPlan.source.label}
        </a>
      </div>

      <Modal open={!!playing} onClose={() => setPlaying(null)} label={playing?.title ?? "영상"}>
        {playing && (
          <div className="aspect-video overflow-hidden rounded-2xl bg-black">
            <iframe
              src={`https://www.youtube.com/embed/${playing.id}?autoplay=1&start=${playing.start}`}
              title={playing.title}
              className="h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}
      </Modal>
    </section>
  );
}
