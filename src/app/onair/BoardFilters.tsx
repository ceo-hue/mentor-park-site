import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import c from "./sections.module.css";

type Props<T extends string> = {
  label: string;
  title?: string;
  /** 제목 위 홀로그램 영문 (예: MENTORS) */
  en?: string;
  all?: ReactNode;
  unit: "건" | "명" | "곳" | "개";
  options: { id: T; label: string; count: number }[];
  value: T;
  onChange: (id: T) => void;
};

export function BoardFilters<T extends string>({label, title, en, all, unit, options, value, onChange}: Props<T>) {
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
  if (title) {
    // 왼쪽은 홀로그램 영문, 오른쪽 끝 토글이 한글 제목과 지금 고른 분류를 함께 보여 준다 (누르면 목록이 열린다).
    return <div ref={box} className={c.filterHeading} data-parallax onKeyDown={keys}>
      <h2 className={c.holoTitle}>
        {en ? <><span className={c.holoEn} aria-hidden="true" data-egg>{en}</span><span className={c.srOnly}>{title}</span></> : <span>{title}</span>}
      </h2>
      <div className={c.menuWrap}>
        <button className={c.menuToggle} type="button" ref={trigger} aria-controls={id} aria-expanded={expanded}
          aria-label={`${title} ${label}: ${selected?.label ?? ""} ${selected?.count ?? 0}${unit}`} onClick={()=>setExpanded(!expanded)}>
          <span className={c.menuName}>{title}</span>
          <span className={c.menuSel}>{selected?.label} <b>{selected?.count}{unit}</b></span>
          <i aria-hidden="true" data-magnetic><Icon name="down" size={16}/></i>
        </button>
        {panel}
      </div>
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
