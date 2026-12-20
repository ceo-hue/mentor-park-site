import { useCallback, useEffect, useRef, useState } from "react";
import type { Member } from "@/components/member/useMember";
import type { Appointment, Choice } from "@/lib/mentoring/member-plaza";
import { savedKey, type Program } from "@/app/support/catalog";

const endpoint="/mentoring/me/plaza";
const hearts="onairplanet.plaza.hearts.v1";
const dates="onairplanet.plaza.dates.v1";
type Lists=Record<Choice,string[]>;
type Snapshot=Lists & {member:Member|null;owner?:string;activity:Appointment[]};
const empty:Lists={liked:[],schedule:[],recorded:[]};

function read(key:string):string[]{
  const raw:unknown=JSON.parse(localStorage.getItem(key)||"[]");
  if(!Array.isArray(raw))return [];
  return key===savedKey?raw.filter(Number.isInteger).map(n=>"support:"+n):raw.filter(v=>typeof v==="string");
}
function guest():Lists {
  try{return {liked:[...read(hearts),...read(savedKey)],schedule:read(dates),recorded:[]};}
  catch{return empty;}
}
async function write(owner:string,kind:Choice,id:string,on:boolean){
  const response=await fetch(endpoint,{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({owner,kind,id,on}),credentials:"same-origin",cache:"no-store",
  });
  if(!response.ok) throw Error(response.status===401||response.status===409?"session":"save");
}

export function useCollections(calendar=false,watchSaved=false) {
  const [state,setState]=useState<Snapshot & {hasCalendar?:boolean}>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [imports,setImports]=useState<Lists>(empty);
  const pending=useRef<AbortController|null>(null);
  const writing=useRef(false);
  const queued=useRef<(()=>Promise<void>)|null>(null);
  const refresh=useCallback(async function reload(){
    if(document.hidden)return;
    if(writing.current){queued.current=reload;return;}
    pending.current?.abort();
    const controller=new AbortController();
    pending.current=controller;
    try{
      const response=await fetch(endpoint+(calendar?"?calendar=1":""),{cache:"no-store",credentials:"same-origin",signal:controller.signal});
      if(!response.ok) throw Error("read");
      const current:Snapshot=await response.json();
      if(controller.signal.aborted)return;
      const local=guest();
      setState(current.member?{...current,hasCalendar:calendar}:{member:null,...local,activity:[]});
      setImports(current.member?local:empty);
      setError("");
    }catch{
      if(!controller.signal.aborted){
        setState(undefined);
        setError("계정 기록을 불러오지 못했습니다. 다시 시도해 주세요.");
      }
    }
  },[calendar]);
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>void refresh());
    const onStorage=(e:StorageEvent)=>{if(!e.key||[hearts,dates,savedKey].includes(e.key))void refresh();};
    window.addEventListener("storage",onStorage);
    window.addEventListener("pageshow",refresh);
    window.addEventListener("focus",refresh);
    document.addEventListener("visibilitychange",refresh);
    const timer=calendar||watchSaved?setInterval(refresh,60000):undefined;
    return ()=>{
      cancelAnimationFrame(frame);
      queued.current=null;
      pending.current?.abort();
      clearInterval(timer);
      window.removeEventListener("storage",onStorage);
      window.removeEventListener("pageshow",refresh);
      window.removeEventListener("focus",refresh);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[refresh,calendar,watchSaved]);

  function finishWrite(){
    writing.current=false;
    setBusy(false);
    const next=queued.current;
    queued.current=null;
    void next?.();
  }

  async function toggle(id:string,kind:Choice="liked"){
    if(!state||writing.current)return;
    if(kind==="recorded"&&!state.owner)return;
    const calendarItem=kind==="schedule";
    const before=state[kind]??[],on=!before.includes(id);
    const next=on?[...before,id]:before.filter(v=>v!==id);
    writing.current=true;
    pending.current?.abort();
    setBusy(true);
    setError("");
    setState({...state,[kind]:next});
    try{
      if(state.owner) await write(state.owner,kind,id,on);
      else {
        const values=calendarItem?next:next.filter(v=>!v.startsWith("support:"));
        localStorage.setItem(calendarItem?dates:hearts,JSON.stringify(values));
      }
    }catch(err){
      if(err instanceof Error&&err.message==="session"){
        setState(undefined);
        queued.current??=refresh;
      }else{
        setState(state);
        setError("변경 사항을 저장하지 못했습니다. 로그인 상태와 연결을 확인해 주세요.");
      }
    }finally{finishWrite();}
  }

  // Old bookmarks are browser-wide. Never attribute them to the first account on a shared device.
  async function importLocal(){
    if(!state?.owner||writing.current)return;
    writing.current=true;
    pending.current?.abort();
    setBusy(true);
    try{
      for(const kind of ["liked","schedule"] as const){
        for(const id of imports[kind])if(!state[kind].includes(id))await write(state.owner,kind,id,true);
      }
      for(const key of [hearts,dates,savedKey])localStorage.removeItem(key);
      queued.current??=refresh;
    }catch(err){
      if(err instanceof Error&&err.message==="session"){
        setState(undefined);
        queued.current??=refresh;
      }else setError("가져오지 못한 항목이 있습니다. 다시 시도해 주세요.");
    }finally{finishWrite();}
  }

  return {member:state?.member,liked:state?.liked??empty.liked,schedule:state?.schedule??empty.schedule,
    recorded:state?.recorded??[],activity:state?.activity??[],toggle,busy,ready:!!state&&(!calendar||!state.member||!!state.hasCalendar),error,refresh,importLocal,
    localCount:imports.liked.length+imports.schedule.length};
}

// Keep the full historical catalog off the initial plaza response.
export function useAllNotices(needed:boolean) {
  const [extra,setExtra]=useState<Program[]>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if (!needed || extra) return;
    const controller=new AbortController();
    fetch("/support/programs",{signal:controller.signal})
      .then(r=>{if(!r.ok) throw Error();return r.json();})
      .then(data=>{if(!Array.isArray(data)) throw Error();setExtra(data);setFailed(false);})
      .catch(()=>{if(!controller.signal.aborted) setFailed(true);});
    return ()=>controller.abort();
  },[needed,extra]);
  return {extra,failed:needed&&failed,loading:needed&&!extra&&!failed};
}
