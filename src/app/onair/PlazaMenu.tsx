"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Member } from "@/components/member/useMember";
import { BrandLogo } from "@/components/ui/LogoMark";
import { Horizon } from "@/components/ui/toggles/Marks";
import { Here } from "./Here";
import { HeaderTools } from "./HeaderTools";
import { Icon } from "./Icon";
import { destinations } from "./destinations";
import type { Tab } from "./directory";
import s from "./plaza.module.css";
import c from "./sections.module.css";

type Props = { tab?: Tab; navigate: (tab: Tab) => void };

/**
 * 광장의 머리줄과 메뉴. 광장과 관리 화면(멘토링 관리 · 사이트 관리)이 함께 쓴다.
 * 휴대폰: 맨 위 머리줄(로고·문구)은 내려 읽을 때 숨고, 위로 올리면 다시 나온다.
 */
export function Masthead({ tab, navigate, member, mine }: Props & { member: Member | null | undefined; mine: boolean }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const phone = window.matchMedia("(max-width:700px)");
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setHidden(phone.matches && y > last && y > 90);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return <>
    <header className={s.header} data-hide={hidden || undefined} data-top="">
      <div className={s.width}>
        <div className={s.top}>
          <Link href="/" aria-label="온에어플래닛 홈" onClick={e => {
            if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            navigate("home");
            window.scrollTo({ top: 0, behavior: "instant" });
          }}><BrandLogo className={s.logo}/></Link>
          <p className={s.creed}><span className={c.srOnly}>온에어플래닛</span><span>창업자의 아이디어가</span> <span><b>ON AIR</b> 할 때까지</span></p>
          <HeaderTools member={member} mine={mine} go={() => navigate("calendar")} hidden={hidden}/>
        </div>
      </div>
    </header>
    <PlazaIndex tab={tab} navigate={navigate}/>
  </>;
}

/** 광장 메뉴: 메뉴 이름만 (건수 같은 아랫줄 설명 없이). 광장 첫 화면은 로고가, MY는 머리줄의 설정이 맡는다. */
function PlazaIndex({ tab, navigate }: Props) {
  return <div className={c.menuBar} data-top="">
    <nav className={s.width + " " + c.index} aria-label="광장 메뉴">
      {destinations.map(d => (
        <Here key={d.tab} data-tab={d.tab} aria-current={tab === d.tab ? "page" : undefined} href={"/?tab=" + d.tab} act={() => navigate(d.tab)}>
          <Icon name={d.icon} size={21}/>
          <span>{d.title}</span>
          <Horizon/>
        </Here>
      ))}
    </nav>
  </div>;
}

/** 휴대폰 아래 탭: 네 섹션 (광장 첫 화면은 로고, MY는 설정). */
export function PlazaDock({ tab, navigate }: Props) {
  return <nav className={s.dock} aria-label="광장 섹션">
    {destinations.map(d => <button key={d.tab} data-tab={d.tab} aria-pressed={tab === d.tab} onClick={() => navigate(d.tab)}>
      <Icon name={d.icon}/>{d.short}
    </button>)}
  </nav>;
}
