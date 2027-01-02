"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BusinessInfo } from "@/components/BusinessInfo";
import { LoginLink } from "@/components/member/LoginLink";
import { LogoutButton } from "@/components/member/LogoutButton";
import { officesOf } from "@/components/member/useMember";
import { PolicyLinks } from "@/components/PolicyLinks";
import { memberLogout } from "@/app/mentoring/logout-action";
import { koreaMinute } from "@/app/support/catalog";
import type { Plaza } from "@/lib/site/onair";
import { useCollections } from "../collections";
import { directory } from "../directory";
import { menuName, titled } from "../names";
import { PlacePicker } from "../PlacePicker";
import { placeName, usePlace } from "../place";
import type { Tale } from "../talk-examples";
import { TalkWrite } from "../TalkWrite";
import { useTalk } from "../useTalk";
import { Centers } from "./Centers";
import { Firms } from "./Firms";
import { Grants } from "./Grants";
import { Glyph, Here, hrefs, names, Planet as Context, type Shown, type Spot, useAt } from "./kit";
import { Community, Events, Front, Mentors, Saved } from "./Pages";
import { Window } from "./Window";
import s from "./planet.module.css";

const noTales: Tale[] = [], menus: Spot[] = ["home", "support", "invest", "space", "event", "talk", "mentor"];
const tabsOf: Record<string, Spot> = { event: "event", talk: "talk", mentor: "mentor", saved: "mine" };

/** 대표의 디자인 샘플을 뼈대로 다시 지은 광장. 자료와 기능은 지금 사이트의 것을 잇는다 */
export default function Planet({ data, samples = noTales }: { data: Plaza; samples?: Tale[] }) {
  const params = useSearchParams(), tab = params.get("tab") ?? "home", group = params.get("group");
  const spot: Spot = tab === "support" ? group === "investors" ? "invest" : group === "spaces" ? "space" : "support" : tabsOf[tab] ?? "home";
  const post = params.get("post"), program = params.get("program"), sought = tab === "search" ? params.get("q") ?? "" : undefined;
  const [minute, setMinute] = useState(data.minute), lists = useMemo(() => directory(data, minute), [data, minute]);
  useEffect(() => { const timer = setInterval(() => setMinute(koreaMinute()), 30000); return () => clearInterval(timer); }, []);
  const { member, liked, schedule, recorded, toggle, ready, busy, error, refresh, loginRequired, setLoginRequired } = useCollections(false, spot === "mine");
  const talk = useTalk({ samples, on: true, own: false, who: member?.role ?? "" }), { load } = talk;
  const [picked, setShown] = useState<Shown>(), [draft, setDraft] = useState<{ open: boolean; board: number; tale?: Tale; turn: number }>({ open: false, board: -1, turn: 0 });
  const [menu, setMenu] = useState(false), [tools, setTools] = useState(false), [asking, setAsking] = useState(false), box = useRef<HTMLDivElement>(null);
  const place = usePlace(), at = useAt();

  // 주소에 적힌 글, 프로그램, 검색어는 창으로 연다
  const event = program ? [...lists.events, ...lists.past].find(i => i.event!.key === program) : undefined;
  const shown: Shown | undefined = loginRequired ? { of: "login" } : picked ?? (post && spot === "talk" ? { of: "post", id: post } : event && spot === "event" ? { of: "event", item: event } : sought !== undefined ? { of: "find", query: sought } : undefined);
  useEffect(() => { if (post && talk.state === "ready") void load(post); }, [post, talk.state, load]);
  useEffect(() => { document.title = titled(spot === "home" ? undefined : spot === "mine" ? names.mine : menuName(tab as never, group ?? undefined)); }, [spot, tab, group]);
  useEffect(() => {
    if (!tools) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setTools(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") setTools(false); };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [tools]);

  function go(next: Spot) { setMenu(false); setShown(undefined); history.pushState(null, "", at(hrefs[next])); window.scrollTo({ top: 0, behavior: "instant" }); }
  function close() { if (loginRequired) { setLoginRequired(false); return; } setShown(undefined); if (post || program || sought !== undefined) history.replaceState(null, "", at(sought !== undefined ? "/" : hrefs[spot])); }
  function allowed() { if (member !== null) return true; setShown(undefined); setLoginRequired(true); return false; }
  const compose = (board = -1, tale?: Tale) => { if (allowed()) setDraft(d => ({ open: true, board, tale, turn: d.turn })); };
  const save = (id: string, kind: "liked" | "schedule" = "liked") => { if (member === null) setShown(undefined); void toggle(id, kind); };

  return <Context value={{ data, minute, lists, go, show: setShown, liked, dated: schedule, save, ready: ready && !busy, talk, compose, allowed }}>
    <div className={s.page}>
      <header className={s.top} data-home={spot === "home" || undefined}><div className={s.wrap + " " + s.bar}>
        <Here className={s.brand} href="/" act={() => go("home")} aria-label="온에어플래닛 홈">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/symbol.svg" alt="" style={{ filter: "brightness(0) invert(1)" }}/>온에어플래닛</Here>
        <nav className={s.menu} id="planet-menu" data-open={menu || undefined} aria-label="메뉴">{menus.map(m => <Here key={m} href={hrefs[m]} aria-current={spot === m ? "page" : undefined} act={() => go(m)}>{names[m]}</Here>)}</nav>
        <div className={s.tools} ref={box}>
          <button type="button" aria-label="통합 검색" title="통합 검색" onClick={() => setShown({ of: "find", query: "" })}><Glyph name="lens"/></button>
          <button type="button" aria-label="저장 목록" title="저장 목록" aria-current={spot === "mine" ? "page" : undefined} onClick={() => go("mine")}><Glyph name="save"/></button>
          <button type="button" aria-label="로그인과 설정" title="로그인과 설정" aria-expanded={tools} onClick={() => setTools(!tools)}><Glyph name="person"/></button>
          <button type="button" className={s.toggle} aria-label="메뉴" aria-expanded={menu} aria-controls="planet-menu" onClick={() => setMenu(!menu)}><Glyph name={menu ? "cross" : "menu"}/></button>
          {tools && <div className={s.sheet}>
            {member && officesOf(member).map(o => <Link key={o.id} href={o.href} prefetch={false}>{o.name}</Link>)}
            <button type="button" onClick={() => { setTools(false); setAsking(true); }}>내 위치<small>{place ? placeName(place) : "고르기"}</small></button>
            {member ? <LogoutButton action={memberLogout}/> : member === null && <LoginLink>로그인</LoginLink>}
          </div>}
        </div>
      </div></header>
      {error && <p className={s.wrap + " " + s.summary} role="alert">{error} <button type="button" className={s.link} onClick={refresh}>다시 시도</button></p>}
      {spot === "home" ? <Front/> : spot === "support" ? <Grants notice={params.get("notice") ?? undefined} open={id => history.replaceState(null, "", at(hrefs.support + (id ? "&notice=" + id : "")))}/>
        : spot === "invest" ? <Firms/> : spot === "space" ? <Centers region={params.get("region") ?? ""}/> : spot === "event" ? <Events/> : spot === "talk" ? <Community/> : spot === "mentor" ? <Mentors/> : <Saved member={member} version={busy ? "saving" : [liked, schedule, recorded].join("|")}/>}
      <footer className={s.foot}><div className={s.wrap}><strong>온에어플래닛</strong><p>창업자의 아이디어가 ON AIR 할 때까지</p><BusinessInfo compact/><PolicyLinks/></div></footer>
      <Window shown={shown} close={close}/>
      <div className={s.borrow}>{asking && <PlacePicker place={place} close={() => setAsking(false)} done={() => {}}/>}
      <TalkWrite key={draft.tale ? draft.tale.id : "new" + draft.turn} open={draft.open} board={draft.board} tale={draft.tale} talk={talk} close={() => setDraft(d => ({ ...d, open: false }))}
        done={id => { const fresh = !draft.tale; setDraft(d => ({ open: false, board: -1, turn: d.turn + (fresh ? 1 : 0) })); if (fresh) setShown({ of: "post", id }); }}/></div>
    </div>
  </Context>;
}
