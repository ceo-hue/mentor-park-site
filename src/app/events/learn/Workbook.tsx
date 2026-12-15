"use client";

import { useState, useRef, useEffect, type ReactNode } from "react";
import { DeckArt } from "./DeckArt";
import { photoSlides } from "./IrSlide";
import type { Lesson } from "./lessons";
import s from "./guides.module.css";

const pad = (n:number) => String(n).padStart(2,"0");

function scrollToItem(el:HTMLElement) {
  el.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}

function Demo() {
  const [customer,setCustomer] = useState("");
  const [confirmed,setConfirmed] = useState(false);
  return <div className={s.stack}>
    <div className={s.demo}>
      <div className={s.folio}><b>RE:SLOT</b><span>예약 관리 시연</span></div>
      <h2 aria-live="polite">15:30　{confirmed?customer+" 예약 확정":"당일 취소"}</h2>
      <fieldset disabled={confirmed}>
        <legend>이 시간에 방문할 수 있는 고객 한 명을 선택하세요.</legend>
        {["고객 A","고객 B","고객 C"].map(name=>
          <label key={name}><input type="radio" name="customer" checked={customer===name} onChange={()=>setCustomer(name)}/>{name}</label>)}
      </fieldset>
      <button disabled={!customer} onClick={()=>{
        if (confirmed) setCustomer("");
        setConfirmed(!confirmed);
      }}>{confirmed?"다시 시연하기":"예약 확정하기"}</button>
    </div>
  </div>;
}

const phases = [
  {name:"가치 검증", from:0, to:4},
  {name:"성장성 검증", from:4, to:7},
  {name:"실행력 검증", from:7, to:10},
  {name:"후속 미팅", from:10, to:11},
];

function saveDraft(lesson:Lesson, draft:string[], checked:boolean[]) {
  const body = [
    lesson.output,
    ...lesson.steps.map((step,i)=>[
      pad(lesson.id==="ir"?i:i+1)+"  "+step.label,
      step.prompt,
      draft[i].trim() || "________________________",
    ].join("\n")),
    "최종 점검",
    ...lesson.checks.map((c,i)=>(checked[i]?"[✓] ":"[ ] ")+c),
  ].join("\n\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF",body],{type:"text/plain;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = lesson.output+".txt";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),15000);
}

export function Workbook({lesson,number,children}:{lesson:Lesson; number:number; children:ReactNode}) {
  const {id,steps,checks} = lesson;
  const ir = id==="ir";
  const demo = id==="vibe-coding";
  const [index,setIndex] = useState(0);
  const [draft,setDraft] = useState(()=>steps.map(()=>""));
  const [checked,setChecked] = useState(()=>checks.map(()=>false));
  const stage = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const touch = useRef<{x:number; y:number} | null>(null);
  const writing = useRef<HTMLDivElement>(null);
  const review = useRef<HTMLDivElement>(null);
  const fields = useRef<(HTMLDetailsElement|null)[]>([]);
  const step = steps[index];
  const slideLabel = ir ? pad(index)+"　"+step.label : "가상 사례　·　1인 미용실 예약 서비스";
  const mediaLabel = ir && photoSlides.includes(index) ? "AI 연출 이미지" : null;
  const expandLabel = ir ? "장표 확대" : "예시 확대";
  const heading = (index && step.question) || lesson.heading;
  const count = checked.filter(Boolean).length;
  useEffect(()=>{
    const close = () => viewer.current?.close();
    window.addEventListener("hashchange", close);
    return ()=>window.removeEventListener("hashchange", close);
  },[]);
  function select(next:number) {
    if (!steps[next]) return;
    setIndex(next);
    if(!viewer.current?.open && stage.current && window.scrollY > 0) scrollToItem(stage.current);
  }
  function openField(i:number) {
    const field = fields.current[i];
    if (!field) return;
    field.open = true;
    field.querySelector("textarea")?.focus({preventScroll:true});
    scrollToItem(field);
  }
  const arrows = [-1,1].map(delta=>
    <button key={delta} aria-label={(delta<0?"이전 ":"다음 ")+(ir?"장표":"예시")}
      aria-disabled={!steps[index+delta]} onClick={()=>select(index+delta)}>
      <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" fill="none" aria-hidden="true">
        <path d={delta<0?"M15 5l-7 7 7 7":"M9 5l7 7-7 7"}/>
      </svg>
    </button>);

  return <>
    <div className={s.stage} ref={stage}>
      <div className={s.shell}>
        <div className={s.hero}>
          <div className={s.lead}>
            <div className={s.eyebrow}>{ir ? "IR 덱 구성법" : "창업 실무 가이드"} <span>/</span> {ir ? slideLabel : pad(number)+"　"+lesson.title}</div>
            <div aria-live="polite">
              <h1>{heading[0]}<br/><em>{heading[1]}</em></h1>
              <p>{ir && index ? step.instruction : lesson.intro}</p>
            </div>
            <div className={s.actions}>
              <button className={s.primary} onClick={()=>openField(index)}>
                <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" aria-hidden="true"><path d="m4 16 13-13 4 4L8 20l-5 1ZM14 6l4 4"/></svg>
                {ir?"이 장 작성하기":"내 초안 쓰기"}
              </button>
              <button onClick={()=>scrollToItem(writing.current!)}>작성 순서 보기 ↓</button>
            </div>
          </div>
          <section className={s.preview} aria-label={ir?"IR 덱 구성 원리":"가상 사례"} onKeyDown={e=>{
            if (demo) return;
            if(e.key==="ArrowLeft") select(Math.max(0,index-1));
            if(e.key==="ArrowRight") select(Math.min(steps.length-1,index+1));
          }}>
            {demo ? <Demo/> : <div aria-live="polite"><DeckArt lesson={lesson} index={index}/></div>}
            <div className={s.controls}>
              <span>{ir ? "전체 "+steps.length+"장" : slideLabel}{mediaLabel && <small>　·　{mediaLabel}</small>}</span>
              {!demo && <>
                {!ir && <span className={s.counter}>{pad(index+1)} <span>/ {pad(steps.length)}</span></span>}
                <button aria-label={expandLabel} title={expandLabel} aria-haspopup="dialog" onClick={()=>viewer.current?.showModal()}>
                  <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" aria-hidden="true">
                    <path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>
                  </svg>
                  {ir && <span>크게 보기</span>}
                </button>
                {arrows}
              </>}
            </div>
            {!demo && <dialog ref={viewer} className={s.viewer} aria-label={ir?"IR 장표 확대 보기":"예시 확대 보기"} data-lenis-prevent=""
              onClick={e=>{if(e.target===viewer.current) viewer.current.close();}}>
              <div>
                <div aria-live="polite"
                  onTouchStart={e=>{
                    const point=e.touches[0];
                    touch.current=e.touches.length===1 ? {x:point.clientX,y:point.clientY} : null;
                  }}
                  onTouchEnd={e=>{
                    if(!touch.current) return;
                    const point=e.changedTouches[0];
                    const dx=point.clientX-touch.current.x;
                    const dy=point.clientY-touch.current.y;
                    touch.current=null;
                    if(Math.abs(dx)>48 && Math.abs(dx)>Math.abs(dy)*1.5) select(index+(dx<0?1:-1));
                  }}>
                  <DeckArt lesson={lesson} index={index}/>
                </div>
                <div className={s.controls}>
                  <span>{ir ? slideLabel : "가상 사례　·　"+step.label}{mediaLabel && <small>　·　{mediaLabel}</small>}</span>
                  {arrows}
                  <button aria-label="확대 보기 닫기" onClick={()=>viewer.current?.close()}>×</button>
                </div>
              </div>
            </dialog>}
          </section>
        </div>
        {ir && <nav className={s.chapters} aria-label="IR 덱 장표 선택">
          {phases.map(({name,from,to})=><div key={name}>
            <strong>{name}</strong>
            <div>{steps.slice(from,to).map((item,i)=>
              <button key={item.label} aria-pressed={from+i===index} onClick={()=>select(from+i)}>
                <span>{pad(from+i)}</span>{item.label}
              </button>)}</div>
          </div>)}
        </nav>}
      </div>
    </div>

    <div ref={writing} className={s.writing+" "+s.shell}>
      <section>
        <div className={s.eyebrow}>직접 작성하기</div>
        <h2>{lesson.output}</h2>
        <p>{ir ? "각 장에서 답할 질문과 필요한 근거를 확인하고, 내 사업의 핵심 내용을 적어 보세요." : "항목을 열어 예시를 읽고 내 사업에 맞게 작성하세요."}</p>
        <div className={s.entries}>
          {steps.map((item,i)=>
            <details key={item.label} ref={el=>{fields.current[i]=el;}}>
              <summary><span>{pad(ir?i:i+1)}</span>{item.label}
                {draft[i].trim() && <small>작성함</small>}
              </summary>
              <div>
                {item.question && <h3>{item.question.join(" ")}</h3>}
                <p>{item.instruction}</p>
                {item.direction && <blockquote><b>장표 구성 방법</b>{item.direction}</blockquote>}
                {item.example && <blockquote><b>가상 사례</b>{item.example}</blockquote>}
                <label>{item.prompt}
                  <textarea rows={3} value={draft[i]} placeholder="여기에 초안을 작성하세요."
                    onChange={e=>setDraft(draft.map((v,j)=>i===j?e.target.value:v))}/>
                </label>
                <div className={s.fieldActions}>
                  <button onClick={()=>select(i)}>{ir?"장표 다시 보기":demo?"시연 화면 보기":"예시 다시 보기"} ↑</button>
                  {i+1<steps.length
                    ? <button onClick={()=>openField(i+1)}>다음 항목　{steps[i+1].label} ↓</button>
                    : <button onClick={()=>scrollToItem(review.current!)}>최종 점검하기 ↓</button>}
                </div>
              </div>
            </details>)}
        </div>
      </section>
      <aside>
        <div className={s.review} ref={review}>
          <h3>완성 전 확인 <span>{count} / {checks.length}</span></h3>
          <progress value={count} max={checks.length} aria-label="점검 진행률"/>
          {checks.map((item,i)=><label key={item}>
            <input type="checkbox" checked={checked[i]} onChange={()=>setChecked(checked.map((v,j)=>j===i?!v:v))}/>{item}
          </label>)}
          <button className={s.primary} onClick={()=>saveDraft(lesson,draft,checked)}>
            {draft.some(d=>d.trim())?"초안":"작성 양식"} 내려받기 (.txt) ↓
          </button>
          <p>입력한 내용은 서버에 저장되지 않습니다. 페이지를 떠나기 전에 파일로 내려받으세요.</p>
        </div>
        {children}
      </aside>
    </div>
  </>;
}
