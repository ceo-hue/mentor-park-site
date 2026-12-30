import { Orb } from "@/components/ui/Orb";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { ProgramIndex, Opportunity } from "./profile";
import styles from "./firmPrograms.module.css";

export function useFirmPrograms(active:boolean) {
  const [index,setIndex]=useState<ProgramIndex>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if (!active || index || failed) return;
    const controller=new AbortController();
    fetch("/support/programs?view=investors",{signal:controller.signal})
      .then(r=>{ if (!r.ok) throw Error(); return r.json(); })
      .then(result=>{
        if (!result || Array.isArray(result)) throw Error();
        if (!controller.signal.aborted) setIndex(result);
      }).catch(()=>{ if (!controller.signal.aborted) setFailed(true); });
    return ()=>controller.abort();
  },[active,index,failed]);
  return {index,failed,retry:()=>setFailed(false)};
}

export function FirmPrograms({items, dark=false}: {items:Opportunity[];dark?:boolean}) {
  return <div className={styles.list} data-dark={dark}>
    {items.map(item=>{
      const local=item.url.startsWith("/");
      return <div className={styles.item} key={item.title+item.url}>
        <span data-status={item.status}>{item.status}</span>
        <strong>{item.title}</strong>
        {item.summary&&<p>{item.summary}</p>}
        {item.target&&<p>대상　{item.target}</p>}
        {item.period&&<p>공고 일정　{item.period}</p>}
        {local?<Link href={item.url} prefetch={false}>공고 상세 보기<Orb small/></Link>:
          <a href={item.url} target="_blank" rel="noopener noreferrer">공식 안내 보기<Orb small/></a>}
      </div>;
    })}
  </div>;
}
