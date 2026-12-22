import Link from "next/link";
import { brand } from "@/content/site";
import s from "./policy.module.css";

export type Section = {id:string; title:string; body:React.ReactNode};

export function Policy({privacy=false,lead,sections}:{privacy?:boolean;lead:string;sections:Section[]}) {
  const title=privacy?"개인정보처리방침":"이용약관";
  return <main id="policy" className={s.page}>
    <header className={s.hero+" holo"}>
      <span aria-hidden className="dots absolute inset-0 opacity-40"/>
      <div><small>ON AIR PLANET　/　{privacy?"PRIVACY":"TERMS"}</small>
      <h1>{title}</h1>
      <p>{lead}</p>
      <span>2026년 12월 22일 작성 · 검토안</span></div>
    </header>
    <nav className={s.tabs} aria-label="정책 전환">
      <Link href="/terms" aria-current={!privacy?"page":undefined}>이용약관</Link>
      <Link href="/privacy" aria-current={privacy?"page":undefined}>개인정보처리방침</Link>
    </nav>
    <div className={s.columns}>
      <nav aria-label="문서 목차" className={s.toc}>
        <strong>목차</strong>
        {sections.map(({id,title},i)=><a href={"#"+id} key={id}><span>{String(i+1).padStart(2,"0")}</span>{title}</a>)}
      </nav>
      <article className={s.body}>
        {sections.map(({id,title,body},i)=><section key={id} id={id}>
          <h2><span>{privacy?String(i+1).padStart(2,"0"):"제"+(i+1)+"조"}</span>{title}</h2>{body}
        </section>)}
        <div className={s.contact}>
          <strong>오리진 파트너스 · 온에어플래닛 운영 문의</strong>
          <div><a href={"mailto:"+brand.email}>{brand.email}</a>　<a href={"tel:"+brand.phone.replaceAll(".","")}>{brand.phone}</a></div>
          <a href="#policy">맨 위로 ↑</a>
        </div>
      </article>
    </div>
  </main>;
}
