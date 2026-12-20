import { useId, useRef, useState } from "react";
import { Icon } from "./Icon";
import c from "./sections.module.css";

type Props<T extends string> = {
  label: string;
  options: { id: T; label: string; count: number }[];
  value: T;
  onChange: (id: T) => void;
};

export function BoardFilters<T extends string>({label, options, value, onChange}: Props<T>) {
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const selected = options.find(o=>o.id===value);
  function close() {
    setExpanded(false);
    if (trigger.current?.offsetWidth) trigger.current.focus({preventScroll:true});
  }
  return <div className={c.filterWrap} onKeyDown={e=>{
    if (e.key==="Escape" && expanded) close();
  }}>
    <button className={c.hamburger} type="button" ref={trigger} aria-controls={id} aria-expanded={expanded}
      onClick={()=>setExpanded(!expanded)}>
      <Icon name={expanded?"close":"menu"} size={18}/>{label}
      <span>{selected?.label} <b>{selected?.count}</b></span><Icon name="down" size={16}/>
    </button>
    <div className={c.filters} data-expanded={expanded} id={id} role="group" aria-label={label+" 선택"}>
      {options.map(o=><button type="button" key={o.id} aria-pressed={value===o.id} onClick={()=>{
        onChange(o.id);
        close();
      }}>{o.label} <span>{o.count}</span></button>)}
    </div>
  </div>;
}
