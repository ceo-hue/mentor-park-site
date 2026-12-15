"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import s from "./guides.module.css";

const paths = [
  "M20 10a8.5 8.5 0 1 1-6-6 M16 11a4.2 4.2 0 1 1-3-3 M12 12l8-8m-3 0v3h3",
  "M3 4h18v13H3z M12 17v4m-4 0h8M7 13l4-4 3 2 3-4",
  "M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10",
  "M5 2h9l5 5v15H5z M14 2v6h5M9 12h6m-6 5h6",
];

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  window.addEventListener("popstate", update);
  return () => {
    window.removeEventListener("hashchange", update);
    window.removeEventListener("popstate", update);
  };
}

function useTopic() {
  return useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => null);
}

// Next.js changes the URL with pushState on arrival from the home scene.
// In that case the browser doesn't update :target, so read the fragment too.
export function GuideArticle({id,title,ids,children}: {
  id:string; title:string; ids:string[]; children:ReactNode;
}) {
  const hash = useTopic();
  const selected = hash && ids.includes(hash) ? hash : ids[0];
  return <article id={id} aria-label={title} className={s.topic}
    data-active={hash === null ? undefined : id === selected}>
    {children}
  </article>;
}

export function GuideNav({topics}: {topics:{id:string; title:string}[]}) {
  const hash = useTopic();
  const current = topics.find(t=>t.id === hash) ?? topics[0];
  return <nav className={s.toc} aria-label="창업 실무 가이드">
    {topics.map(({id,title},i)=>
      <a key={id} href={"#"+id} aria-current={current.id===id?"location":undefined}
        onClick={event=>{
          if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) window.scrollTo(0,0);
        }}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={paths[i]} /></svg>
        {title}
      </a>)}
  </nav>;
}
