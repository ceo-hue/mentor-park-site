import Link from "next/link";
import type { CSSProperties } from "react";
import { brand } from "../../content";
import { BrandLogo } from "@/components/ui/LogoMark";
import { destinations, finish, legs, route } from "./route";
import { tones } from "../scene-03/timeline";
import { universeHref } from "@/app/support/journey";
import s from "./voyage.module.css";

export function VoyageAnchors() {
  return <div className={s.anchors} data-voyage="" aria-hidden="true">
    {route.slice(1).map((id,i)=><div id={id} key={id} style={{top:100*(i+1)/legs+"%"}}/>)}
  </div>;
}

export function Voyage() {
  return <>
    <div data-messages="" className={s.messages} inert>
      {destinations.map(({id,label,name,lines,href,action},i)=>
        <section key={id} className={s.scene} style={{"--tone":tones[i]} as CSSProperties} inert>
          <p>{label}<i/>{name}</p>
          <h2>{lines.map(line=><span key={line}>{line}</span>)}</h2>
          <Link className={s.go} href={href} prefetch={false}>{action} <span aria-hidden="true">→</span></Link>
        </section>)}
      <nav className={s.selector} aria-label="여정 이동">
        <a href="#m-fields" aria-label="네 행성으로 돌아가기">
          <svg width="21" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" fill="none" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
        </a>
        {destinations.map(({id,label,short},i)=>
          <a href={"#"+id} key={id} aria-label={label} style={{"--tone":tones[i]} as CSSProperties}>{short}</a>)}
        <a href={"#"+finish}>시작하기 ↗</a>
      </nav>
    </div>
    <footer data-landing="" className={s.landing} inert>
      <div className={s.city} aria-hidden="true"/>
      <div className={s.approach}>
        <h2>스타트업의 시작, 지금 바로 <Link href="/onair" prefetch={false} className={s.onair}><i aria-hidden="true"/>ON AIR</Link></h2>
      </div>
      <div className={s.base}>
        <a href="#m-intro" aria-label="온에어플래닛 처음으로"><BrandLogo className={s.logo}/></a>
        <small>© {new Date().getFullYear()} {brand.nameEn}</small>
        <a href={"tel:"+brand.phone.replaceAll(".","")}>{brand.phone}</a>
        <a href={"mailto:"+brand.email}>{brand.email}</a>
        <Link href={universeHref}>우주 지도 ✦</Link>
        <Link href="/mentoring/inquiry" prefetch={false}>프로젝트 의뢰</Link>
        <a href="#m-fields">행성으로 ↑</a>
      </div>
    </footer>
  </>;
}
