"use client";

import { Constellation } from "@/components/ui/toggles/Constellation";
import fx from "@/components/ui/toggles/toggles.module.css";
import { drafts } from "@/app/support/journey";
import { modes, inquiry } from "@/app/universe/project-design/packages";
import { projectMode, recommend, type Expert } from "@/lib/mentoring/project-match";
import { Orb } from "@/components/ui/Orb";
import { LoginLink } from "@/components/member/LoginLink";
import { useMember } from "@/components/member/useMember";
import { Consent } from "@/components/Consent";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { INQUIRY_FIELDS, INQUIRY_LINK_LIMIT, INQUIRY_MESSAGE_LIMIT, PROJECT_STAGES, PROJECT_TOPICS } from "@/lib/mentoring/inquiries";
import type { RequesterContact } from "@/lib/mentoring/requester-contact";
import { submitProjectInquiry } from "@/app/mentoring/inquiry-actions";
import { InquiryContext, useInquiryDraft } from "@/app/mentoring/InquiryContext";
import s from "./inquiry.module.css";

const subscribe=()=>()=>{};
const loadDraft=()=>drafts.get(inquiry);
const noDraft=()=>undefined;
const STEPS=["필요한 일","내용과 연락처"] as const;

/** 지금 고른 협업 방식과 분야. 옆의 큐브가 이 값을 따라 빛난다 */
export type Plan={mode:string;topics:string[]};

export function ProjectInquiryForm({ submissionId, experts, contact, onPlan }: { submissionId: string; experts:Expert[]; /** 로그인한 본인의 연락처 */ contact:RequesterContact|null; onPlan:(plan:Plan)=>void }) {
  const member=useMember();
  const saved=useSyncExternalStore(subscribe,loadDraft,noDraft);
  const [choice,setChoice]=useState<{mode?:string;topics:string[]}>();
  const mode=projectMode(choice?.mode??saved?.get("mode")?.[0]);
  const topics=choice?.topics??saved?.get("topics")??[];
  const plan=JSON.stringify({mode:mode??"",topics});
  useEffect(()=>onPlan(JSON.parse(plan)),[plan,onPlan]);
  const suggestions=mode?recommend(experts,topics,mode):[];
  const [state, submitAction, pending] = useActionState(submitProjectInquiry, {});
  const formRef = useInquiryDraft(state.ok);
  // 3D 설계에서 고른 내용은 이 창에만 있다. 로그인하러 나가면 사라지므로 그때는 로그인을 권하지 않는다
  const [continued]=useState(()=>drafts.has(inquiry));
  const [step,setStep]=useState<1|2>(1);
  const first=useRef<HTMLHeadingElement>(null);
  const second=useRef<HTMLHeadingElement>(null);
  const moved=useRef(false);
  const filled=Boolean(contact?.name||contact?.email||contact?.phone);

  function go(to:1|2) { moved.current=true; setStep(to); }
  // 단계를 옮기면 새 단계의 처음부터 보이고, 화면 낭독기도 그 제목부터 읽는다
  useEffect(()=>{
    if(!moved.current) return;
    (step===1?first:second).current?.focus({preventScroll:true});
    const top=formRef.current?.getBoundingClientRect().top??0;
    window.scrollTo({top:Math.max(0,top+window.scrollY-124),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  },[step,formRef]);

  if (state.ok) {
    return (
      <div role="status" className={s.done}>
        <p className={s.badge}>접수 완료</p>
        <h2>프로젝트 의뢰를 잘 받았습니다.</h2>
        <p className={s.note}>내용을 확인한 뒤 남겨 주신 연락처로 안내드리겠습니다. {state.linked?"내 워크스페이스에서 담당자와 진행상황을 확인할 수 있습니다.":"접수 이메일로 기업·기관 계정에 로그인하면 내 의뢰를 확인할 수 있습니다. 계정이 없다면 같은 이메일로 회원가입해 주세요."}</p>
        <div className={s.links}>
          <Link href={state.linked?"/universe?tab=projects":"/mentoring/login?next=%2Funiverse%3Ftab%3Dprojects"} className={s.primary}>{state.linked?"내 의뢰 확인하기":"로그인하고 내 의뢰 보기"}<Orb/></Link>
          <Link href="/" className={s.secondary}>홈으로</Link>
          <Link href="/onair#crew" className={s.secondary}>멘토 소개 보기</Link>
        </div>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      onChange={event=>{
        if(!["mode","topics"].includes(event.target.name)) return;
        const data=new FormData(event.currentTarget);
        setChoice({mode:String(data.get("mode")??""),topics:data.getAll("topics").map(String)});
      }}
      className={s.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const form = new FormData(event.currentTarget);
        if (step===1) {
          if (form.has("topics")) return go(2);
          const topic=event.currentTarget.querySelector<HTMLInputElement>('input[name="topics"]');
          topic?.setCustomValidity("관심 분야를 하나 이상 골라 주세요.");
          topic?.reportValidity();
          topic?.setCustomValidity("");
          return;
        }
        startTransition(() => submitAction(form));
      }}
    >
      <input type="hidden" name="submission_id" value={submissionId} />
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>웹사이트<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {!contact&&!continued&&step===1&&<p className={s.note}>
        회원이면 <LoginLink>로그인하고 시작하세요</LoginLink>. 저장된 이름과 연락처가 자동으로 채워집니다.
      </p>}
      <ol className={s.steps}>
        {STEPS.map((label,i)=><li key={label} aria-current={step===i+1?"step":undefined}>
          <span aria-hidden="true">{step>i+1?"✓":i+1}</span>
          {label}
        </li>)}
      </ol>

      <div hidden={step!==1} className={s.step}>
        <h2 ref={first} tabIndex={-1} className="sr-only">1단계. {STEPS[0]}</h2>
        <p className={s.note}>현재 단계와 필요한 업무를 알려 주세요. 아래에서 추천 전문가와 협업 범위를 확인할 수 있습니다.</p>

        <fieldset className={s.group}>
          <legend>현재 단계</legend>
          <div className={s.pills} data-fx="wave">
            {PROJECT_STAGES.map((stage, i) => (
              <label key={stage}>
                <input type="radio" name="stage" value={stage} required={i === 0} />
                {stage}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className={s.group}>
          <legend>관심 분야 <span>(여러 개 선택)</span></legend>
          <div className={`${s.pills} ${fx.sky}`}>
            {PROJECT_TOPICS.map((topic) => (
              <label key={topic}>
                <input type="checkbox" name="topics" value={topic} />
                {topic}
              </label>
            ))}
            <Constellation />
          </div>
        </fieldset>

        <fieldset className={s.group}>
          <legend>협업 방식</legend>
          <div className={s.modes} data-fx="wave">
            {modes.map(m=><label key={m.name}>
              <b><input type="radio" required name="mode" value={m.name}/>{m.name}</b>
              <span>{m.text}</span>
            </label>)}
          </div>
        </fieldset>
        <section aria-label="추천 전문가" aria-live="polite" className={s.experts}>
          <h2>추천 전문가</h2>
          {!!suggestions.length&&<div>
            {suggestions.map(({expert,reason,fields})=><Link href={"/mentoring/mentors/"+expert.slug} key={expert.slug} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={expert.photo} alt="" width={44} height={52}/>
              <span><strong>{expert.name} 멘토</strong><em>{fields.join(" · ")}</em>
                <small>{reason}</small></span>
              <span aria-hidden="true">↗</span><span className="sr-only">프로필 새 창에서 보기</span>
            </Link>)}
          </div>}
          <p>{!mode||!topics.length?"관심 분야와 협업 방식을 선택하면 적합한 전문가를 추천해 드립니다.":suggestions.length?"선택한 분야와 협업 방식에 맞춰 공개 프로필에서 후보를 찾았습니다. 일정과 업무 범위를 협의한 뒤 담당자를 확정합니다.":"해당 분야는 운영팀이 문의 내용을 검토한 뒤 적합한 전문가를 안내합니다."}</p>
          {topics.includes("법인 설립")&&<p className={s.accent}>법인 설립 준비에 대한 추천입니다. 등기·세무 업무는 해당 전문가와 별도로 조율합니다.</p>}
        </section>
        {step===1&&<button type="submit" className={s.primary}>
          다음: {STEPS[1]}<Orb/>
        </button>}
      </div>

      {/* 1단계에서는 꺼 둔다: 아직 보이지 않는 필수 칸 때문에 '다음'이 막히지 않게 한다 */}
      <fieldset disabled={step!==2} hidden={step!==2} className={s.step}>
        <legend className="sr-only">2단계. {STEPS[1]}</legend>
        <h2 ref={second} tabIndex={-1} className="sr-only">2단계. {STEPS[1]}</h2>
        <InquiryContext />
        <label className={s.field}>
          <span>문의 내용</span>
          <textarea
            name="message"
            required
            maxLength={INQUIRY_MESSAGE_LIMIT}
            rows={6}
            placeholder="지금 하고 있는 일, 가장 막히는 부분, 기대하는 도움을 알려 주세요."
          />
        </label>

        <label className={s.field}>
          <span>참고 링크 <small>(선택 · IR 덱, 데모, 서비스 주소)</small></span>
          <input name="link" type="url" inputMode="url" maxLength={INQUIRY_LINK_LIMIT} placeholder="https://" />
        </label>

        <div className={s.contact}>
          <div>
            {INQUIRY_FIELDS.map(({ name, label, type, autoComplete, maxLength, required }) => (
              <label key={name} className={s.field}>
                <span>{label} {!required && <small>(선택)</small>}</span>
                <input name={name} type={type} autoComplete={autoComplete} maxLength={maxLength} required={required}
                  defaultValue={name==="organization"?undefined:contact?.[name]} />
              </label>
            ))}
          </div>
          {filled&&<p className={s.accent}>로그인한 계정의 정보로 채웠습니다. 이번 의뢰에 쓸 연락처가 다르면 바꿔 주세요.</p>}
        </div>

        <p className={s.note}>배정된 담당 멘토와 팀원은 사업 단계, 관심 분야와 협업 방식만 확인합니다. 연락처, 문의 원문과 참고 링크는 운영 담당자가 관리합니다.</p>
        <p className={s.accent}>{member?"로그인한 계정의 내 워크스페이스에 의뢰가 저장됩니다.":"비회원 의뢰는 입력한 이메일을 인증한 기업·기관 계정에서 볼 수 있습니다. 본인 이메일을 정확히 입력해 주세요."}</p>
        <Consent kind="project" recipient="박용근 멘토와 프로젝트 운영 담당자" />
        {state.error && <p role="alert" className={s.error}>{state.error}</p>}
        <div className={s.send}>
          <button type="button" onClick={()=>go(1)} disabled={pending} className={s.secondary}>
            <span aria-hidden="true">←</span> 이전
          </button>
          <button type="submit" disabled={pending} className={s.primary}>
            {pending ? "접수 중…" : "프로젝트 의뢰 보내기"}<Orb/>
          </button>
        </div>
      </fieldset>
    </form>
  );
}
