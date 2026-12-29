import { Views } from "@/components/Views";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { LoginLink } from "@/components/member/LoginLink";
import { LogoutButton } from "@/components/member/LogoutButton";
import { infoHref, officesOf, PLAZA_ROLE, useMember, type Member } from "@/components/member/useMember";
import { Orb } from "@/components/ui/Orb";
import { Dawn } from "@/components/ui/toggles/Marks";
import { memberLogout } from "@/app/mentoring/logout-action";
import type { WorkspaceItem } from "@/app/mentoring/me/plaza/workspace";
import { MyProjects } from "@/app/universe/MyProjects";
import { useWorkspaceLists } from "@/app/universe/useWorkspaceLists";
import { badge, koreaToday } from "@/app/universe/workspaceView";
import { HoloTitle } from "./HoloTitle";
import { Icon } from "./Icon";
import type { Item, Tab } from "./directory";
import { Reading, talkInfo } from "./Talk";
import { BOARD } from "@/lib/talk/talk";
import { MINE, type Tale } from "./talk-examples";
import type { Talk } from "./useTalk";
import s from "./plaza.module.css";
import g from "./grants.module.css";
import m from "./my.module.css";

/** MY의 코너. 왼쪽에서 고르면 오른쪽에서 바로 본다 */
export const corners = [
  { id: "calendar", label: "내 일정", icon: "calendar" },
  { id: "saved", label: "관심", icon: "heart" },
  { id: "posts", label: "내 글", icon: "mentor" },
  { id: "history", label: "내 활동", icon: "check" },
  { id: "projects", label: "내 의뢰", icon: "cube" },
  { id: "info", label: "내 정보", icon: "user" },
] as const;
export type Corner = (typeof corners)[number]["id"];
export const isCorner = (tab: Tab): tab is Corner => corners.some(c => c.id === tab);

type Props = {
  corner: Corner;
  member: Member | null | undefined;
  navigate: (tab: Tab) => void;
  /** 담거나 뺀 것이 바뀌면 달라지는 값: 목록을 다시 읽는다 */
  version: string;
  find: (id: string) => Item | undefined;
  photo: (slug: string) => string | undefined;
  read: (item: Item) => ReactNode;
  heart: (item: { id: string; title: string }) => ReactNode;
  drop: (id: string) => void;
  talk: Talk; compose: (board: number, tale?: Tale) => void; allowed: () => boolean;
  /** 이 기기에 남아 있던 관심과 일정을 계정으로 옮기는 버튼 */
  carry?: ReactNode;
};

const empty = { calendar: "담은 일정이 없습니다.", saved: "관심 항목이 없습니다.", history: "활동 기록이 없습니다." };
const start: Record<keyof typeof empty, [Tab, string]> = { calendar: ["support", "지원사업"], saved: ["support", "지원사업"], history: ["event", "프로그램"] };

export function MySpace(p: Props) {
  const { corner, member, navigate, talk: { tales } } = p;
  const account = useMember();
  const { lists, error, retry } = useWorkspaceLists(!!member, true, p.version);
  const written = tales.filter(x => x.me), answered = tales.filter(x => !x.me && x.answered);
  const counts: Partial<Record<Corner, number>> = {
    calendar: lists?.calendar.filter(i => !i.past).length, saved: lists?.saved.length, history: lists?.history.length,
    posts: written.length + answered.length,
  };
  const label = corners.find(c => c.id === corner)!.label;
  const offices = officesOf(member);

  let body: ReactNode;
  if (corner === "posts") body = <MyTales {...p} written={written} answered={answered}/>;
  else if (member === null) body = <div className={m.none}><p>로그인이 필요합니다.</p><LoginLink className={s.cta}>로그인<Orb/></LoginLink></div>;
  else if (!member) body = <p role="status" className={m.none}>불러오는 중…</p>;
  else if (corner === "projects") body = <MyProjects light/>;
  else if (corner === "info") body = <div className={m.sheet}>
    <dl className={g.hosts}>
      <div><dt>이름</dt><dd>{member.name || "등록 전"}</dd></div>
      <div><dt>구분</dt><dd>{PLAZA_ROLE[member.role]}</dd></div>
      <div><dt>이메일</dt><dd>{account?.email || "등록 전"}</dd></div>
    </dl>
    <Link className={s.cta} href={infoHref(member)} prefetch={false}>정보 고치기<Orb/></Link>
  </div>;
  else if (error) body = <div className={m.none}><p role="alert">{error}</p><button className={s.cta} onClick={retry}>다시 시도<Orb/></button></div>;
  else if (!lists) body = <p role="status" className={m.none}>불러오는 중…</p>;
  else {
    const rows = lists[corner], [to, name] = start[corner];
    body = <>
      {corner !== "history" && p.carry}
      {rows.length ? groupsOf(corner, rows).map(([title, items]) => <Group key={title} title={title} count={items.length}>
        {items.map((item, i) => <Row key={item.id ?? title + i} item={item} home={member.home} {...p}/>)}
      </Group>) : <div className={m.none}><p>{empty[corner]}</p><button className={s.cta} onClick={() => navigate(to)}>{name} 보기<Orb/></button></div>}
    </>;
  }

  return <>
    <HoloTitle en="MY" ko="MY"/>
    <div className={m.split}>
      <div className={m.side}>
        <div className={"night-head " + m.who}>
          {member ? <><strong>{member.name || "회원"}</strong><em>{PLAZA_ROLE[member.role]}</em><LogoutButton action={memberLogout} className={m.logout}/>{account?.email && <span>{account.email}</span>}</>
            : member === null ? <><strong>로그인 전</strong><LoginLink>로그인<Orb small/></LoginLink></> : <strong>MY</strong>}
        </div>
        <nav className={m.corners} aria-label="MY 코너">{corners.map(c => <a key={c.id} href={"/?tab=" + c.id} aria-current={corner === c.id ? "page" : undefined}
          onClick={e => { if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(c.id); }}>
          <Icon name={c.icon} size={20}/><span>{c.label}</span>{!!counts[c.id] && <b>{counts[c.id]}</b>}
        </a>)}</nav>
        {!!offices.length && <div className={m.offices}>{offices.map(o => <Link key={o.id} href={o.href} prefetch={false}>
          <Icon name={o.id === "mentor" || o.id === "company" ? "mentor" : "settings"} size={18}/>{o.name}<Orb small/></Link>)}</div>}
      </div>
      <section key={corner} className={m.main} aria-label={label} aria-live="polite">
        <h2>{label}</h2>
        {body}
      </section>
    </div>
  </>;
}

/** 일정은 다가오는 것과 지난 것, 관심은 종류, 활동은 한 묶음 */
function groupsOf(corner: Corner, rows: WorkspaceItem[]): [string, WorkspaceItem[]][] {
  if (corner === "history") return [["", rows]];
  const names = corner === "calendar" ? ["", "지난 일정"] : [...new Set(rows.map(r => r.kind))];
  const at = (r: WorkspaceItem) => corner === "calendar" ? r.past ? "지난 일정" : "" : r.kind;
  return names.map((name): [string, WorkspaceItem[]] => [name, rows.filter(r => at(r) === name).toSorted((a, b) => Number(!!a.past) - Number(!!b.past))])
    .filter(([, items]) => items.length);
}

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return <>{title && <h3 className={m.group}>{title}<b>{count}</b></h3>}<ul className={m.rows}>{children}</ul></>;
}

function Row({ item, corner, home, find, photo, read, heart, drop }: { item: WorkspaceItem; home: string } & Props) {
  const [open, setOpen] = useState(false);
  const id = item.id ?? "", folds = /^(support|event):/.test(id) && item.kind !== "비공개";
  const face = id.startsWith("mentor:") ? photo(id.slice(7)) : undefined;
  // 활동은 남은 날짜가 아니라 무엇을 했는지
  const mark = corner === "history" ? item.status?.split(" · ")[0] ?? "" : badge(item, koreaToday());
  const found = folds && open ? find(id) : undefined;
  const inner = <>
    {face ? <i className={m.face} style={{ backgroundImage: `url("${face}")` }}/> : <span className={m.mark} data-soon={/^(D-[0-7]|오늘)$/.test(mark) || undefined}>{mark || item.kind}</span>}
    <span className={m.text}><strong>{item.title}</strong><span>{[corner === "saved" || !mark ? "" : item.kind, item.info].filter(Boolean).join(" · ")}</span></span>
  </>;
  const href = item.href ?? (item.kind === "멘토링" ? home : undefined);
  return <li data-on={open || undefined} data-past={item.past || undefined}>
    <div className={m.head}>
      {folds ? <button type="button" className={m.line} aria-expanded={open} onClick={() => setOpen(!open)}>{inner}<Dawn size={24}/></button>
        : href?.startsWith("/") ? <Link className={m.line} href={href} prefetch={false}>{inner}<Orb small/></Link>
        : href ? <a className={m.line} href={href} target="_blank" rel="noopener noreferrer">{inner}<Orb small/></a>
        : <div className={m.line}>{inner}</div>}
      {corner === "saved" && id && heart({ id, title: item.title })}
      {corner === "calendar" && item.kind === "비공개" && id && <button type="button" className={m.drop} onClick={() => drop(id)}>빼기</button>}
    </div>
    {open && <div className={s.modal + " " + g.inside}><div>{found ? read(found) : <p role="status">불러오는 중…</p>}</div></div>}
  </li>;
}

/** 내가 쓴 글과 댓글 단 글. 아직 없으면 어떤 모습인지 예시로 보인다 */
function MyTales({ talk, compose, allowed, navigate, written, answered }: Props & { written: Tale[]; answered: Tale[] }) {
  const sample = !written.length && !answered.length;
  const pick = (ids: string[]) => talk.tales.filter(x => !x.real && ids.includes(x.id));
  const groups: [string, Tale[]][] = [["쓴 글", sample ? pick(MINE.written) : written], ["댓글 단 글", sample ? pick(MINE.answered) : answered]];
  return <>
    {groups.every(([, rows]) => !rows.length) && <p role="status" className={m.none}>{talk.state === "loading" ? "불러오는 중…" : "쓴 글이 없습니다."}</p>}
    {groups.map(([title, rows]) => !!rows.length && <Group key={title} title={title} count={rows.length}>
      {rows.map(x => <Post key={x.id} tale={x} {...{ talk, compose, allowed, sample }}/>)}
    </Group>)}
    <button className={s.cta + " " + m.more} onClick={() => navigate("talk")}>커뮤니티 보기<Orb/></button>
  </>;
}

function Post({ tale: x, sample, ...rest }: { tale: Tale; sample: boolean } & Pick<Props, "talk" | "compose" | "allowed">) {
  const [open, setOpen] = useState(false);
  return <li data-on={open || undefined}>
    <div className={m.head}><button type="button" className={m.line} aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className={m.mark} data-board="">{BOARD[x.b]}</span>
      <span className={m.text}><strong>{x.title}</strong><span>{[sample && "예시", talkInfo(x)].filter(Boolean).join(" · ")}{x.real && <> · <Views item={"talk:" + x.id}/></>}</span></span>
      <Dawn size={24}/>
    </button></div>
    {open && <div className={s.modal + " " + g.inside}><div><Reading tale={x} {...rest} inside/></div></div>}
  </li>;
}
