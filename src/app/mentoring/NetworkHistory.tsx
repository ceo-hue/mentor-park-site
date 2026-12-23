import { Saturn } from "@/components/ui/toggles/Marks";
import type { ReactNode } from "react";
import type { History } from "@/lib/mentoring/network";
import { T } from "./ui";

/** 2026-11-02 → 2026.11.02 */
const dot = (d: string) => (d ? d.replaceAll("-", ".") : "");
const CHIP = `inline-flex items-center rounded-full border border-ink/10 bg-sky-0 px-2.5 py-0.5 ${T.caption}`;

function Block({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <section className="rounded-2xl border border-ink/10 bg-white p-4">
      <h3 className={`${T.strong}`}>
        {title} <span className="text-mute">{children.length}</span>
      </h3>
      {children.length ? <ul className="mt-2 grid gap-2">{children}</ul> : <p className={`mt-2 ${T.small} text-mute`}>{empty}</p>}
    </section>
  );
}

/**
 * 한 사람의 연결 기록 (운영자 · 멘토 · 회원 화면이 같이 쓴다).
 * 무엇을 넣을지는 부르는 쪽이 이미 걸렀다. introAction은 소개 기록 옆에 붙는 단추(지우기 등)
 */
export function NetworkHistory({ history, knownBy, introAction }: { history: History; knownBy?: string[]; introAction?: (linkId: string) => ReactNode }) {
  const { programs, mentors, people, intros, timeline } = history;
  return (
    <div className="grid gap-3">
      {knownBy && knownBy.length > 0 && (
        <p className={`rounded-xl bg-sky-0 px-3 py-2 ${T.small}`}>
          <b>이 사람을 아는 멘토</b> · {knownBy.join(", ")}
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Block title="참여한 프로그램" empty="아직 기록이 없습니다.">
          {programs.map((p) => (
            <li key={p.key} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className={T.body}>
                <b>{p.name}</b> <span className={`${T.small} text-mute`}>{p.sub}</span>
              </span>
              <span className="flex flex-wrap gap-1">{p.how.map((h) => <span key={h} className={CHIP}>{h}</span>)}</span>
            </li>
          ))}
        </Block>
        <Block title="만난 멘토" empty="아직 기록이 없습니다.">
          {mentors.map((m) => (
            <li key={m.key}>
              <p className={T.body}>
                <b>{m.name}</b> <span className={`${T.caption} text-mute`}>{dot(m.at)}</span>
              </p>
              <p className={`${T.small} text-mute`}>{m.how.join(" · ")}</p>
            </li>
          ))}
        </Block>
        <Block title="연결된 사람" empty="직접 연결된 사람이 없습니다.">
          {people.map((p) => (
            <li key={p.key}>
              <p className={T.body}>
                <b>{p.name}</b> {p.sub && <span className={`${T.small} text-mute`}>{p.sub}</span>}
              </p>
              <p className={`${T.small} text-mute`}>
                {p.how.join(" · ")}
                {p.via ? ` · ${p.via} 소개` : ""}
              </p>
            </li>
          ))}
        </Block>
        <Block title="소개" empty="소개 기록이 없습니다.">
          {intros.map((i, n) => (
            <li key={`${i.at}-${n}`} className="flex items-start justify-between gap-2">
              <span>
                <span className={T.body}>{i.text}</span> <span className={`${T.caption} text-mute`}>{dot(i.at)}</span>
                {i.note && <span className={`block ${T.small} text-mute`}>{i.note}</span>}
              </span>
              {i.linkId && introAction?.(i.linkId)}
            </li>
          ))}
        </Block>
      </div>
      {timeline.length > 0 && (
        <details className="rounded-2xl border border-ink/10 bg-white p-4">
          <summary className={`flex w-fit list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden cursor-pointer ${T.strong}`}>
            히스토리 <span className="text-mute">{timeline.length}</span><Saturn size={20} />
          </summary>
          <ol className="mt-2 grid gap-1.5">
            {timeline.map((t, n) => (
              <li key={n} className={`flex gap-3 ${T.small}`}>
                <span className={`w-20 shrink-0 ${T.caption} text-mute`}>{dot(t.at)}</span>
                <span>{t.text}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
