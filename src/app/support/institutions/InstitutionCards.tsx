"use client";

import { Orb } from "@/components/ui/Orb";
import { useEffect, useId, useMemo, useState } from "react";
import { Dawn } from "@/components/ui/toggles/Marks";
import { findInstitution, firstTel, indexOf, loadDirectory, localOf, nearby, type Directory, type Institution, type Local } from "./institutions";
import styles from "./institutions.module.css";

/** 기관 자료는 처음 필요할 때 한 번만 읽는다 */
export function useDirectory() {
  const [dir, setDir] = useState<Directory | null>(null);
  useEffect(() => { let live = true; loadDirectory().then(d => { if (live) setDir(d); }); return () => { live = false; }; }, []);
  const ix = useMemo(() => dir ? indexOf(dir.institutions) : null, [dir]);
  return { dir, ix };
}

function Tel({ tel }: { tel?: string }) {
  if (!tel) return null;
  const n = firstTel(tel);
  return <span className={styles.tel}>{n ? <a className={styles.link} href={`tel:${n}`}>{tel}</a> : tel}</span>;
}

function Home({ home, label = "홈페이지 ↗" }: { home?: string; label?: string }) {
  return home ? <a className={styles.link} href={home} target="_blank" rel="noopener noreferrer">{label}</a> : null;
}

/** 기관 카드: 분류 · 단계 · 전화 · 홈페이지 · 주소 · 거점 · 대표 사업 */
export function InstitutionCard({ inst, onClose, id }: { inst: Institution; onClose?: () => void; id?: string }) {
  return <aside className={styles.card} id={id} aria-label={`기관 ${inst.name}`}>
    <header>
      <small>{[inst.cat, inst.region, inst.district].filter(Boolean).join(" · ")}</small>
      <b>{inst.name}</b>
      {onClose && <button type="button" onClick={onClose} aria-label="기관 정보 닫기">×</button>}
    </header>
    {inst.sub && <p className={styles.sub}>{inst.sub}</p>}
    {(!!inst.stages?.length || !!inst.forms?.length) && <div className={styles.chips}>
      {inst.stages?.map(s => <span key={"s" + s} data-stage>{s}</span>)}
      {inst.forms?.map(f => <span key={"f" + f}>{f}</span>)}
    </div>}
    <dl>
      {inst.tel && <div><dt>전화</dt><dd><Tel tel={inst.tel} /></dd></div>}
      {inst.place && <div><dt>거점</dt><dd>{inst.place}</dd></div>}
      {inst.addr && <div><dt>주소</dt><dd>{inst.addr}</dd></div>}
      {inst.parent && <div><dt>소관</dt><dd>{inst.parent}</dd></div>}
      {inst.rep && <div><dt>대표 사업</dt><dd className={styles.rep}>{inst.rep.split(" | 거점:")[0]}</dd></div>}
    </dl>
    <div className={styles.actions}>
      <Home home={inst.home} />
      <a className={styles.link} href={`/mentoring/site/old/support?q=${encodeURIComponent(inst.name.replace(/\(.*\)$/, ""))}`}>이 기관 사업 찾기</a>
    </div>
  </aside>;
}

/** 공고의 주관·수행 기관 이름: 기관 자료에 있으면 눌러서 연락처 카드 */
export function InstitutionName({ name, region }: { name: string; region?: string }) {
  const { ix } = useDirectory();
  const [open, setOpen] = useState(false);
  const id = useId();
  const inst = useMemo(() => ix ? findInstitution(name, ix, region) : undefined, [ix, name, region]);
  if (!inst) return <>{name}</>;
  return <>
    <button type="button" className={styles.name} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{name}</button>
    {open && <InstitutionCard id={id} inst={inst} onClose={() => setOpen(false)} />}
  </>;
}

const localName = (local: Local) => (local.upper && !local.district.startsWith(local.upper.slice(0, 2)) ? local.region + " " : "") + local.district;

/** 접힌 기관: 이름과 전화만. 누르면 줄 아래에 전체 카드가 열린다 */
function Folded({ id, panel, kind, name, tel, open, local, onToggle }: {
  id: string; panel: string; kind: string; name: string; tel?: string; open: boolean; local?: boolean; onToggle: () => void;
}) {
  return <div className={styles.fold} data-open={open || undefined} data-local={local || undefined}>
    <button type="button" id={id} aria-expanded={open} aria-controls={open ? panel : undefined} onClick={onToggle}>
      <small>{kind}</small><b>{name}</b><i aria-hidden>{open ? "접기" : "자세히"}<Dawn size={20} /></i>
    </button>
    <Tel tel={tel} />
  </div>;
}

/** 시·군·구 창업 창구 카드 */
export function LocalCard({ local, onClose, id }: { local: Local; onClose?: () => void; id?: string }) {
  return <aside className={styles.card} id={id} data-local aria-label={`${local.district} 창업 창구`}>
    <header>
      <small>우리 동네 창업 창구{local.programs ? ` · 자체 사업 ${local.programs}개` : ""}</small>
      <b>{localName(local)}</b>
      {onClose && <button type="button" onClick={onClose} aria-label="기관 정보 닫기">×</button>}
    </header>
    <dl>
      {local.desk && <div><dt>창구</dt><dd>{local.desk}</dd></div>}
      {local.tel && <div><dt>대표전화</dt><dd><Tel tel={local.tel} /></dd></div>}
      {local.hub && <div><dt>거점</dt><dd>{local.hub}</dd></div>}
      {local.addr && <div><dt>주소</dt><dd>{local.addr}</dd></div>}
    </dl>
    <div className={styles.actions}><Home home={local.home} label="시·군·구 홈페이지 ↗" /></div>
  </aside>;
}

/** 지역 공고 상세 아래: 그 시·군·구의 창업 창구 */
export function LocalDesk({ region, district }: { region: string; district: string }) {
  const { dir } = useDirectory();
  const local = useMemo(() => dir ? localOf(region, district, dir.local) : undefined, [dir, region, district]);
  return local ? <div className={styles.desk}><LocalCard local={local} /></div> : null;
}

/** 목록 맨 위: 고른 지역(시·군·구)의 지원 기관, 또는 이름으로 찾은 기관을 접힌 카드로 가로로 */
export function InstitutionStrip({ region, district, query, kind, skip }: { region: string; district: string; query: string; /** 이 종류의 기관만. 지역에 없으면 전국에서 */ kind?: string; /** 대학 줄에 이미 있는 기관 */ skip?: Set<number> }) {
  const { dir } = useDirectory();
  const [more, setMore] = useState({ key: "", n: 12 });
  const [opened, setOpened] = useState({ key: "", id: "" });
  const uid = useId();
  const key = region + "|" + district + "|" + query;
  const n = more.key === key ? more.n : 12;
  const list = useMemo(() => {
    if (!dir || !kind) return dir ? nearby(dir.institutions, region, district, query).filter(i => !skip?.has(i.id)) : [];
    const some = dir.institutions.filter(i => i.cat === kind), here = some.filter(i => i.region === region);
    return here.length ? here : some;
  }, [dir, region, district, query, kind, skip]);
  const local = useMemo(() => dir && district ? localOf(region, district, dir.local) : undefined, [dir, region, district]);
  if (!dir || !list.length && !local) return null;
  const openId = opened.key === key ? opened.id : "";
  const inst = list.find(i => String(i.id) === openId);
  const toggle = (id: string) => setOpened({ key, id: openId === id ? "" : id });
  const close = () => { toggle(openId); document.getElementById(uid + openId)?.focus(); };
  const place = kind ? `${list[0]?.region === region && region || "전국"} ${kind}` : [region, district.split(" ").pop()].filter(Boolean).join(" ");
  return <section className={styles.strip} aria-label="지원 기관">
    <h3>{kind ? place : query.trim().length >= 2 && !region ? `'${query.trim()}' 지원 기관` : `${place} 지원 기관`} <span>{(list.length || 1).toLocaleString("ko-KR")}곳</span></h3>
    <ul key={key}>{/* 조건이 바뀌면 줄을 처음부터 보여준다 */}
      {local && <li><Folded id={uid + "local"} panel={uid} kind="우리 동네 창업 창구" name={localName(local)} tel={local.tel} local
        open={openId === "local"} onToggle={() => toggle("local")} /></li>}
      {list.slice(0, n).map(i => <li key={i.id}><Folded id={uid + i.id} panel={uid} name={i.name} tel={i.tel}
        kind={[i.cat, i.region, i.district].filter(Boolean).join(" · ")} open={openId === String(i.id)} onToggle={() => toggle(String(i.id))} /></li>)}
      {n < list.length && <li className={styles.moreItem}>
        <button type="button" onClick={() => setMore({ key, n: n + 24 })}>{(list.length - n).toLocaleString("ko-KR")}곳 더 보기<Orb small /></button>
      </li>}
    </ul>
    {(inst || local && openId === "local") && <div className={styles.opened}>
      {inst ? <InstitutionCard key={inst.id} id={uid} inst={inst} onClose={close} /> : <LocalCard id={uid} local={local!} onClose={close} />}
    </div>}
  </section>;
}
