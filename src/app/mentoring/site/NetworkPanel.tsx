import Link from "next/link";
import { historyOf, kindOfNode, mentorsWhoKnow, personRows, type Network } from "@/lib/mentoring/network";
import { keyOfPersonId, personId } from "@/lib/mentoring/network-data";
import { NetworkHistory } from "../NetworkHistory";
import { DeleteLinkButton, NetworkLinkForm, type NetOption } from "../NetworkLinkForm";
import { T } from "../ui";

/** 목록에 한 번에 보이는 사람 수 */
const PAGE = 60;

const href = (q: string, id?: string) => {
  const p = new URLSearchParams({ tab: "network" });
  if (q) p.set("q", q);
  if (id) p.set("person", id);
  return `/mentoring/site?${p}`;
};

/** 사이트 관리 · 연결: 모든 사람의 연결 기록 (운영자만) */
export function NetworkPanel({ net, query, selected }: { net: Network; query: string; selected?: string }) {
  const q = query.trim().toLowerCase();
  const rows = personRows(net).filter((r) => !q || r.name.toLowerCase().includes(q) || r.sub.toLowerCase().includes(q) || r.key.includes(q));
  const mentors = [...net.nodes.values()].filter((n) => n.kind === "mentor" && (net.byNode.get(n.key)?.length ?? 0) > 0);
  const key = keyOfPersonId(net, selected);
  const node = key ? net.nodes.get(key) : null;
  const history = key ? historyOf(net, key) : null;
  const people = [...net.nodes.values()].filter((n) => n.kind === "person").length;
  const programs = [...net.nodes.values()].filter((n) => n.kind === "program").length;
  const options: NetOption[] = [
    ...[...net.nodes.values()].filter((n) => n.kind === "mentor").map((n) => ({ value: n.key, label: n.name, group: "멘토" as const })),
    ...personRows(net).map((r) => ({ value: `p:${personId(r.key)}`, label: r.sub ? `${r.name} · ${r.sub}` : r.name, group: "사람" as const })),
  ];

  return (
    <div className="grid gap-5">
      <div className="rounded-2xl bg-sky-0 p-4">
        <p className={T.strong}>사람과 사람의 연결 기록</p>
        <p className={`mt-1 ${T.small} text-mute`}>
          행사 멘토링 신청, 1:1 멘토링, 멘토링 참가, 멘토 고객관리, PMF 인터뷰, 직접 적은 소개를 이메일 기준으로 한 사람에게 묶었습니다. 사람 {people}명 · 멘토 {mentors.length}명 · 프로그램 {programs}개 · 기록 {net.ties.length}건.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <aside className="grid content-start gap-3">
          <form action="/mentoring/site" className="flex gap-2">
            <input type="hidden" name="tab" value="network" />
            <input name="q" defaultValue={query} placeholder="이름 · 소속 · 이메일 검색" aria-label="사람 검색" className="min-h-10 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 text-base outline-none focus:border-planet-ink" />
            <button className="shrink-0 rounded-full bg-ink px-4 text-sm font-bold text-white hover:bg-planet-ink">찾기</button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {mentors.map((m) => (
              <Link key={m.key} href={href(query, personId(m.key))} className={`rounded-full border px-2.5 py-0.5 ${T.caption} ${m.key === key ? "border-planet-ink bg-planet-ink text-white" : "border-ink/10 bg-white hover:border-planet-ink"}`}>
                {m.name} 멘토
              </Link>
            ))}
          </div>
          <ul className="grid gap-1.5" aria-label="사람 목록">
            {rows.slice(0, PAGE).map((r) => {
              const id = personId(r.key);
              const on = r.key === key;
              return (
                <li key={r.key}>
                  <Link href={href(query, id)} aria-current={on ? "true" : undefined} className={`block rounded-xl border px-3 py-2 ${on ? "border-planet-ink bg-sky-0" : "border-ink/10 bg-white hover:border-planet-ink"}`}>
                    <span className={T.strong}>{r.name}</span> {r.sub && <span className={`${T.small} text-mute`}>{r.sub}</span>}
                    <span className={`block ${T.caption} text-mute`}>
                      프로그램 {r.programs} · 멘토 {r.mentors} · 연결 {r.people}
                      {r.last ? ` · ${r.last.replaceAll("-", ".")}` : ""}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {rows.length > PAGE && <p className={`${T.small} text-mute`}>{rows.length - PAGE}명 더 있습니다. 검색으로 좁혀 주세요.</p>}
          {rows.length === 0 && <p className={`${T.small} text-mute`}>{q ? "찾는 사람이 없습니다." : "아직 연결 기록이 없습니다."}</p>}
        </aside>

        <section className="min-w-0">
          {node && history ? (
            <div className="grid gap-3">
              <div>
                <h2 className={T.heading}>
                  {node.name}
                  {node.kind === "mentor" ? "" : node.sub ? <span className={`ml-2 ${T.small} text-mute`}>{node.sub}</span> : null}
                </h2>
                <p className={`${T.small} text-mute`}>{node.kind === "person" ? node.key : node.sub}</p>
              </div>
              <NetworkHistory history={history} knownBy={node.kind === "person" ? mentorsWhoKnow(net, node.key) : undefined} introAction={(id) => <DeleteLinkButton id={id} />} />
              {kindOfNode(node.key) !== "program" && <NetworkLinkForm from={node.kind === "person" ? `p:${personId(node.key)}` : node.key} fromName={node.name} options={options} />}
            </div>
          ) : (
            <p className={`rounded-2xl border border-dashed border-ink/20 p-6 text-center ${T.small} text-mute`}>왼쪽에서 사람이나 멘토를 고르면 연결 기록이 보입니다.</p>
          )}
        </section>
      </div>
    </div>
  );
}
