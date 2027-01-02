import Link from "next/link";
import type { ReactNode } from "react";
import { Orb } from "@/components/ui/Orb";
import { archives, drafts, oldHref, oldPages, type OldPage } from "./old-pages";

const row = "flex min-h-14 items-center gap-3 px-5 py-3 text-[15px] font-bold transition-colors hover:bg-sky-1";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="px-1 text-sm font-bold text-mute">{title}</h2>
      <ul className="mt-2 divide-y divide-ink/10 overflow-hidden rounded-2xl border border-ink/10 bg-white">{children}</ul>
    </section>
  );
}

/** 사이트 관리 · 개발 페이지: 공개를 닫은 페이지와 아직 공개하지 않은 시안. 새 창에서 연다 */
export function OldPanel() {
  const open = (name: string, href: string, note?: string) => (
    <li key={href}>
      <a href={href} target="_blank" rel="noopener" className={row}>
        <span>{name}</span>
        {note && <span className="text-xs font-semibold text-mute">{note}</span>}
        <span className="ml-auto"><Orb small /></span>
      </a>
    </li>
  );
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <Group title="쓰지 않는 페이지">
        {(Object.keys(oldPages) as OldPage[]).filter((id) => !archives.includes(id)).map((id) => open(oldPages[id].name, oldHref(id), oldPages[id].was))}
        <li><Link href="/mentoring/site?tab=pmf" prefetch={false} className={row}>PMF 쇼룸 관리<span className="ml-auto"><Orb small /></span></Link></li>
      </Group>
      <div className="grid gap-6">
        <Group title="시안">{drafts.map(([name, href]) => open(name, href))}</Group>
        <Group title="지원사업 자료">{archives.map((id) => open(oldPages[id].name, oldHref(id), oldPages[id].was))}</Group>
      </div>
    </div>
  );
}
