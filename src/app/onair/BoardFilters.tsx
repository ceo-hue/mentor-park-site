import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import c from "./sections.module.css";

type Props<T extends string> = {
  label: string;
  title?: string;
  all?: ReactNode;
  unit: "건" | "명" | "곳" | "개";
  options: { id: T; label: string; count: number }[];
  value: T;
  onChange: (id: T) => void;
};

export function BoardFilters<T extends string>({label, title, all, unit, options, value, onChange}: Props<T>) {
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
  const showSelection = !title || value !== options[0]?.id;
  const toggle = <button className={c.hamburger} type="button" ref={trigger} aria-controls={id} aria-expanded={expanded}
    data-selected={showSelection} aria-describedby={title ? id+"-hint" : undefined} onClick={()=>setExpanded(!expanded)}>
    <Icon name={expanded?"close":"menu"} size={title?20:18}/>
    <strong>{title || label}</strong>
    <span>{showSelection && selected?.label} <b>{selected?.count}{unit}</b></span>
    <Icon name="down" size={16}/>
  </button>;
  return <div ref={box} className={title?c.filterHeading:c.filterWrap} onKeyDown={e=>{
    if (e.key==="Escape" && expanded) close();
  }}>
    {title && <span id={id+"-hint"} hidden>{label} 선택</span>}
    {title?<h2>{toggle}</h2>:toggle}
    <div className={c.filters} hidden={!expanded} id={id} role="group" aria-label={label+" 선택"}>
      {options.map(o=><button type="button" key={o.id} aria-pressed={value===o.id} onClick={()=>{
        onChange(o.id);
        close();
      }}>{o.label} <span>{o.count}{unit}</span></button>)}
    </div>
    {all}
  </div>;
}
