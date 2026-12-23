"use client";

import fx from "@/components/ui/toggles/toggles.module.css";
import { useEffect, useRef } from "react";
import { notices, optionalIssue, type NoticeKind } from "@/lib/legal";
import s from "./consent.module.css";

type Props = {
  kind:NoticeKind;
  checked?:boolean;
  onChange?:(checked:boolean)=>void;
  recipient?:string;
};

export function Consent({kind,checked,onChange,recipient}:Props) {
  const info=notices[kind];
  const signup=kind==="signup";
  const optional=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    const checkbox=optional.current;
    const form=checkbox?.form;
    if (!form || !checkbox) return;
    const check = (event: SubmitEvent) => {
      const issue=optionalIssue(new FormData(form),kind);
      if (!issue) return;
      event.preventDefault();
      event.stopPropagation();
      checkbox.setCustomValidity(issue.error);
      checkbox.reportValidity();
      checkbox.setCustomValidity("");
    };
    form.addEventListener("submit",check,true);
    return ()=>form.removeEventListener("submit",check,true);
  },[kind]);
  return <fieldset className={s.box}>
    <legend className="sr-only">{info.title} 동의</legend>
    <div className={s.head}>
      <strong>개인정보 수집·이용</strong>
      <a href={"/privacy#"+kind} target="_blank" rel="noopener noreferrer">처리방침 보기 <span aria-hidden>↗</span><span className="sr-only"> (새 창)</span></a>
    </div>
    <dl>
      <dt>목적</dt><dd>{info.purpose}</dd>
      <dt>필수 항목</dt><dd>{info.fields}</dd>
      {recipient && <><dt>확인 주체</dt><dd>{recipient}</dd></>}
      <dt>보유 기간</dt><dd><strong>{info.period}</strong></dd>
    </dl>
    <p>동의를 거부할 수 있습니다. 필수 항목에 동의하지 않으면 {info.title} 절차를 진행할 수 없습니다.</p>
    {signup && <div className={s.line}>
      <label><input type="checkbox" className={fx.check} name="terms" required />[필수] 이용약관에 동의합니다.</label>
      <a href="/terms" target="_blank" rel="noopener noreferrer">약관 보기 <span aria-hidden>↗</span><span className="sr-only"> (새 창)</span></a>
    </div>}
    <label className={s.line}>
      <input type="checkbox" className={fx.check} name={signup || kind==="role"?"agree":"consent"} required checked={checked}
        onChange={onChange ? e=>onChange(e.target.checked) : undefined}/>
      <span>[필수] 개인정보 수집·이용에 동의합니다.</span>
    </label>
    {info.optional && <div className={s.optional}>
      <label><input type="checkbox" className={fx.check} name="optionalConsent" ref={optional}/><span>[선택] {info.optional} 수집·이용에 동의합니다.</span></label>
      <p>{info.optionalPurpose}에 사용하며 보유 기간은 위와 같습니다. 동의하지 않아도 선택 입력란을 비우고 제출할 수 있습니다.</p>
    </div>}
  </fieldset>;
}
