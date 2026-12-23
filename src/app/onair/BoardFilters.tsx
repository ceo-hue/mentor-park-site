import { SculptureOrb } from "@/components/ui/toggles/SculptureOrb";
import type { Sculpture } from "@/components/ui/toggles/sculptures";
import t from "@/components/ui/toggles/toggles.module.css";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import c from "./sections.module.css";

type Props<T extends string> = {
  /** 토글이 품은 조형물: 워크스페이스의 같은 서비스와 짝 */
  art: Sculpture;
  label: string;
  title?: string;
  paired?: boolean;
  /** 제목 위 홀로그램 영문 (예: MENTORS) */
  en?: string;
  all?: ReactNode;
  /** 도구 줄: 왼쪽에 검색창, 오른쪽에 같은 토글 (제목 없이) */
  search?: ReactNode;
  unit: "건" | "명" | "곳" | "개";
  options: { id: T; label: string; count: number }[];
  value: T;
  onChange: (id: T) => void;
};

/** 광장 목록 검색창: 도구 줄 왼쪽에서 남는 폭을 모두 쓴다. */
export function ToolSearch({label, placeholder, value, onChange}: {
  label: string; placeholder: string; value: string; onChange: (value: string) => void;
}) {
  return <label className={c.toolSearch}>
    <Icon name="search" size={18}/>
    <input type="search" aria-label={label} placeholder={placeholder} value={value} maxLength={60}
      onChange={e=>onChange(e.target.value)}/>
  </label>;
}

export function BoardFilters<T extends string>({art, label, title, en, all, search, paired, unit, options, value, onChange}: Props<T>) {
  const [expanded, setExpanded] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const selected = options.find(o=>o.id===value);
  useEffect(()=>{
    if(!expanded) return;
    function outside(e:Event) {
      if(!box.current?.contains(e.target as Node)) setExpanded(false);
    }
    document.addEventListener("click",outside);
    document.addEventListener("focusin",outside);
    return ()=>{
      document.removeEventListener("click",outside);
      document.removeEventListener("focusin",outside);
    };
  },[expanded]);

  function close() {
    setExpanded(false);
    trigger.current?.focus({preventScroll:true});
  }
  const panel = <div className={c.filters} hidden={!expanded} id={id} role="group" aria-label={label+" 선택"}>
    {options.map((o,i)=><button type="button" key={o.id} data-wide={i===0 && options.length%2===1 || undefined} aria-pressed={value===o.id} onClick={()=>{
      onChange(o.id);
      close();
    }}>{o.label} <span>{o.count}{unit}</span></button>)}
    {title && all && <div className={c.panelAll} onClick={()=>setExpanded(false)}>{all}</div>}
  </div>;
  const keys = (e: React.KeyboardEvent) => { if (e.key==="Escape" && expanded) close(); };
  /** 한글 이름 + 고른 분류 + 조형물을 품은 행성. 누르면 목록이 열린다. */
  const lens = (name: string) => <div className={c.menuWrap+" "+t.art} data-art={art}>
    <button className={c.menuToggle} type="button" ref={trigger} aria-controls={id} aria-expanded={expanded}
      aria-label={`${name === label ? "" : name + " "}${label}: ${selected?.label ?? ""} ${selected?.count ?? 0}${unit}`} onClick={()=>setExpanded(!expanded)}>
      <span className={c.menuName}>{name}</span>
      <span className={c.menuSel}>{selected?.label} <b>{selected?.count}{unit}</b></span>
      <SculptureOrb kind={art}/>
    </button>
    {panel}
  </div>;
  if (paired) return <div ref={box} className={c.grantPicker} onKeyDown={keys}>{lens(label)}</div>;
  if (search !== undefined && !title) {
    return <div ref={box} className={c.toolRow} onKeyDown={keys}>{search}{lens(label)}</div>;
  }
  if (title) {
    // 왼쪽은 홀로그램 영문, 오른쪽 끝 토글이 한글 제목과 지금 고른 분류를 함께 보여 준다 (누르면 목록이 열린다).
    return <div ref={box} className={c.filterHeading} data-parallax onKeyDown={keys}>
      <h2 className={c.holoTitle}>
        {en ? <><span className={c.holoEn} aria-hidden="true" data-egg>{en}</span><span className={c.srOnly}>{title}</span></> : <span>{title}</span>}
      </h2>
      {lens(title)}
    </div>;
  }
  const toggle = <button className={c.hamburger} type="button" ref={trigger} aria-controls={id} aria-expanded={expanded}
    onClick={()=>setExpanded(!expanded)}>
    <Icon name={expanded?"close":"menu"} size={18}/>
    <strong>{label}</strong>
    <span>{selected?.label} <b>{selected?.count}{unit}</b></span>
    <Icon name="down" size={16}/>
  </button>;
  return <div ref={box} className={c.filterWrap} onKeyDown={keys}>
    {toggle}
    {panel}
    {all}
  </div>;
}
