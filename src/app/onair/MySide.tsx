"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { LoginLink } from "@/components/member/LoginLink";
import { officesOf, PLAZA_ROLE, type Member } from "@/components/member/useMember";
import { Orb } from "@/components/ui/Orb";
import { Dawn } from "@/components/ui/toggles/Marks";
import { AdminTabLink, useAdminNav } from "@/app/mentoring/admin/AdminNavigation";
import { corners, mentorMenus, siteMenus, type Corner } from "./corners";
import { Icon } from "./Icon";
import m from "./my.module.css";

export type Group = "my" | "mentor" | "admin";
export type Here = { group: Group; id: string };
type Menu = { id: string; label: string; icon: Parameters<typeof Icon>[0]["name"]; href: string };
type Props = {
  here: Here;
  member: Member | null | undefined;
  /** 메뉴 오른쪽 숫자. 파란 바탕은 확인할 일 */
  counts?: Record<string, number | undefined>;
  todo?: readonly string[];
  /** 멘토링 관리에서 지금 보는 멘토 */
  mentor?: string;
  /** 광장 안에서는 주소만 바꿔 바로 옮긴다 */
  navigate?: (corner: Corner) => void;
};

/** 이동 중인 곳의 이름: 멘토링 관리는 "schedule", "settings:mail", 나머지는 "admin/events", "my/calendar" */
export const placeKey = ({ group, id }: Here) => group === "mentor" ? id : group + "/" + id;
const placeOf = (key: string): Here => {
  const [group, id] = key.split("/");
  return id ? { group: group as Group, id } : { group: "mentor", id: key.split(":")[0] };
};
/** 지금 있는 곳. 누른 메뉴는 새 화면이 오기 전에 바로 켜 보인다 */
export function useHere(here: Here) {
  const { going } = useAdminNav();
  return going ? placeOf(going) : here;
}

const plain = (e: MouseEvent) => !(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

/** MY의 왼쪽: 누구인지, 그리고 MY · 멘토링 관리 · 사이트 관리의 메뉴. 한 번에 한 묶음만 아래로 펼친다 */
export function MySide({ here: at, member, counts = {}, todo = [], mentor, navigate }: Props) {
  const here = useHere(at), { go } = useAdminNav(), search = useSearchParams();
  const [open, setOpen] = useState(false);
  const side = useRef<HTMLDivElement>(null);
  // 낮은 화면에서 아래쪽 메뉴를 열었으면 그 메뉴가 보이게 왼쪽만 내린다
  useEffect(() => {
    const box = side.current, on = box?.querySelector("[aria-current]");
    if (!box || !on || box.scrollHeight <= box.clientHeight) return;
    const under = on.getBoundingClientRect().bottom + 12 - Math.min(box.getBoundingClientRect().bottom, innerHeight);
    if (under > 0) box.scrollTop += under;
  }, [at.group, at.id]);
  const work = at.group !== "my";

  /** 멘토링 관리 안에서 옮길 때는 보던 멘토와 날짜를 이어 간다 */
  function mentorHref(id: string, home: string) {
    const params = new URLSearchParams(at.group === "mentor" ? search.toString() : home.split("?")[1]);
    if (at.group === "mentor" && mentor) params.set("mentor", mentor);
    // 메일 링크로 연 예약 · 역제안 카드와 고객은 한 번만 연다
    for (const key of ["booking", "proposal", "contact"]) params.delete(key);
    if (id !== at.id) params.delete("sub");
    if (id === "schedule") params.delete("tab"); else params.set("tab", id);
    return "/mentoring/admin" + (params.size ? "?" + params : "");
  }

  const groups: { id: Group; name: string; menus: Menu[] }[] = [
    { id: "my", name: "MY",
      // 내 멘토링은 멘토링에 참여하는 기업의 코너다. 멘토와 기관은 관리 메뉴로 간다
      menus: corners.filter(x => x.id !== "mentoring" || member?.role === "company" || at.id === x.id).map(x => ({ ...x, href: "/?tab=" + x.id })) },
  ];
  const links = [];
  for (const o of officesOf(member)) {
    if (o.id === "mentor") groups.push({ id: "mentor", name: o.name, menus: mentorMenus.map(x => ({ ...x, href: mentorHref(x.id, o.href) })) });
    else if (o.id === "admin") groups.push({ id: "admin", name: o.name, menus: siteMenus.map(x => ({ ...x, href: "/mentoring/site" + (x.id === "events" ? "" : "?tab=" + x.id) })) });
    else if (o.id !== "company") links.push(o);
  }

  const enter = (group: Group, menu: Menu, e: MouseEvent) => {
    setOpen(false);
    if (group !== "my" || !plain(e)) return;
    if (navigate) { e.preventDefault(); navigate(menu.id as Corner); } else go("my/" + menu.id);
  };
  const row = (group: Group, menu: Menu, rest: { className?: string; "aria-expanded"?: boolean; "aria-current"?: "page" }, children: React.ReactNode) =>
    group === "my"
      ? <Link key={menu.id} href={menu.href} prefetch={false} {...rest} onClick={e => enter(group, menu, e)}>{children}</Link>
      : <AdminTabLink key={menu.id} to={placeKey({ group, id: menu.id })} href={menu.href} {...rest} onClick={e => enter(group, menu, e)}>{children}</AdminTabLink>;
  const count = (id: string) => !!counts[id] && <b data-todo={todo.includes(id) || undefined} aria-label={counts[id] + "건"}>{counts[id]}</b>;

  const now = groups.find(x => x.id === here.group), menu = now?.menus.find(x => x.id === here.id);
  const waiting = todo.reduce((sum, id) => sum + (counts[id] ?? 0), 0);
  return <div ref={side} className={m.side} data-work={work || undefined}>
    {work && <button type="button" className={m.fold} aria-expanded={open} aria-controls="my-menus" onClick={() => setOpen(!open)}>
      <Icon name="menu" size={20}/><span>{now?.name}</span><strong>{menu?.label}</strong>{!!waiting && <b data-todo="" aria-label={"확인할 일 " + waiting + "건"}>{waiting}</b>}<Dawn size={24}/>
    </button>}
    <div className={"night-head " + m.who}>
      {member ? <><strong>{member.name || "회원"}</strong><em>{PLAZA_ROLE[member.role]}</em>{member.email && <span>{member.email}</span>}</>
        : member === null ? <><strong>로그인 전</strong><LoginLink>로그인<Orb small/></LoginLink></> : <strong>MY</strong>}
    </div>
    <nav id="my-menus" className={m.menus} data-open={open || undefined} aria-label="MY 메뉴">
      {groups.map(x => <div key={x.id} className={m.set} data-group={x.id}>
        {(groups.length > 1 || work) && row(x.id, x.menus[0], { className: m.name, "aria-expanded": here.group === x.id },
          <><span>{x.name}</span><Dawn size={22}/></>)}
        {here.group === x.id && <div className={m.corners}>{x.menus.map(y => row(x.id, y, { "aria-current": here.id === y.id ? "page" : undefined },
          <><Icon name={y.icon} size={20}/><span>{y.label}</span>{count(y.id)}</>))}</div>}
      </div>)}
      {links.map(o => <Link key={o.id} className={m.name} href={o.href} prefetch={false}><span>{o.name}</span><Orb small/></Link>)}
    </nav>
  </div>;
}
