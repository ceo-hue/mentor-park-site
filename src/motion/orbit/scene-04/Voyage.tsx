import { PolicyLinks } from "@/components/PolicyLinks";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";
import { brand } from "../../content";
import { destinations, finish, legs, route } from "./route";
import { tones } from "../scene-03/timeline";
import { BusinessInfo } from "@/components/BusinessInfo";
import { Orb } from "@/components/ui/Orb";
import { Satellite } from "@/components/ui/toggles/Satellite";
import { SpaceLink } from "./SpaceLink";
import { OnAirGate } from "./OnAirGate";
import { Sunrise } from "./Sunrise";
import { BrandLogo } from "@/components/ui/LogoMark";
import s from "./voyage.module.css";

export function VoyageAnchors() {
  return <div className={s.anchors} data-voyage="" aria-hidden="true">
    {route.slice(1).map((id,i)=><div id={id} key={id} style={{top:100*(i+1)/legs+"%"}}/>)}
  </div>;
}

export function Voyage() {
  const pathname = usePathname();
  return <>
    <div data-messages="" className={s.messages} inert>
      {destinations.map(({id,href,label,name,lines,action},i)=>
        <section key={id} className={s.scene} style={{"--tone":tones[i]} as CSSProperties} inert>
          <p>{label}<i/>{name}</p>
          <h2>{lines.map(line=><span key={line}>{line}</span>)}</h2>
          <SpaceLink href={href} className={s.go}>{action}<Orb /></SpaceLink>
        </section>)}
      <nav className={s.selector} aria-label="여정 이동">
        <a href="#m-fields" aria-label="네 행성으로 돌아가기">
          <svg width="21" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" fill="none" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
        </a>
        {destinations.map(({id,href,label,short},i)=>
          <SpaceLink key={id} href={href} aria-label={`${label} 둘러보기`} style={{"--tone":tones[i]} as CSSProperties}>{short}</SpaceLink>)}
        <a href={"#"+finish}>시작하기 ↗</a>
        <Satellite follow track tone="#fff"/>
      </nav>
    </div>
    <footer data-landing="" className={s.landing} inert>
      <Sunrise/>
      <div className={s.approach}>
        <h2>스타트업의 시작, 지금 바로</h2>
        <BrandLogo className={s.mark}/>
        <OnAirGate/>
      </div>
      <div className={s.base}>
        <BusinessInfo compact />
        <PolicyLinks />
        <small>© {new Date().getFullYear()} {brand.nameEn}</small>
        <a href={"tel:"+brand.phone.replaceAll(".","")}>{brand.phone}</a>
        <a href={"mailto:"+brand.email}>{brand.email}</a>
        <Link href={pathname === "/preview/project/journey" ? "/preview/project" : "/universe/project"} prefetch={false}>프로젝트 의뢰</Link>
      </div>
    </footer>
  </>;
}
