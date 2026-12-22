"use client";

import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";
import { usePathname } from "next/navigation";
import { returnPath, withReturn } from "@/lib/mentoring/return-path";
import { loginHref, signupHref } from "./useMember";

// The email may open in another tab. Keep the actual filters and answers on this browser,
// and send only a short reference with the public destination.
const storageKey = "onair.login.view.v1";
const views = new Map<string,unknown>();
type Snapshot = {id:string; time:number; path:string; scroll:number; data:Record<string,unknown>};

function snapshot(): Snapshot | undefined {
  try {
    const url=new URL(location.href);
    if (!url.searchParams.has("resume")) return;
    const value:Snapshot | null=JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!value) return;
    if (Date.now()-value.time > 86_400_000) {
      localStorage.removeItem(storageKey);
      return;
    }
    if (url.searchParams.get("resume")!==value.id) return;
    url.searchParams.delete("resume");
    if (returnPath(url.pathname+url.search+url.hash)===value.path) return value;
  } catch { /* Storage is optional. */ }
}

/** Register only navigation state, never a contact form, credential or user profile. */
export function useLoginView<T>(key:string, state:T, restore:(saved:T)=>void, ready=true) {
  const done=useRef(false);
  useEffect(()=>{
    views.set(key,state);
    return ()=>{views.delete(key);};
  },[key,state]);
  useEffect(()=>{
    if(!ready || done.current) return;
    const saved=snapshot();
    if (!saved || !Object.hasOwn(saved.data,key)) return;
    const frame=requestAnimationFrame(()=>{
      done.current=true;
      restore(saved.data[key] as T);
      requestAnimationFrame(()=>window.scrollTo({top:saved.scroll,behavior:"instant"}));
    });
    return ()=>cancelAnimationFrame(frame);
  },[key,restore,ready]);
}

function currentDestination() {
  const url=new URL(location.href);
  url.searchParams.delete("resume");
  const path=returnPath(url.pathname+url.search+url.hash);
  if (!path || !views.size) return path;
  try {
    const id=crypto.randomUUID();
    const saved:Snapshot={id,time:Date.now(),path,scroll:window.scrollY,data:Object.fromEntries(views)};
    localStorage.setItem(storageKey,JSON.stringify(saved));
    url.searchParams.set("resume",id);
    return returnPath(url.pathname+url.search+url.hash);
  } catch { return path; }
}

type Props = Omit<ComponentPropsWithoutRef<"a">,"href"> & {join?:boolean};

export function LoginLink({join,onClick,...props}:Props) {
  const pathname=usePathname();
  const base=join?signupHref:loginHref;
  return <a {...props} href={withReturn(base,pathname)} onClick={event=>{
    onClick?.(event);
    if (!event.defaultPrevented) event.currentTarget.href=withReturn(base,currentDestination());
  }}/>;
}
