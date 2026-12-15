"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { BrandLogo } from "@/components/ui/LogoMark";
import { brand, cta } from "../../content";
import { sunrise } from "./sunrise";
import styles from "./finale.module.css";

function Arrow() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7">
    <path d="M3 12h17m-7-7 7 7-7 7"/>
  </svg>;
}

export function Finale() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => sunrise(canvas.current!), []);

  return <footer id="m-contact" className={styles.finale}>
    <section className={styles.sky} aria-labelledby="contact-heading">
      <canvas ref={canvas} aria-hidden="true"/>
      <div className={styles.message}>
        <div className={styles.eyebrow} aria-hidden="true">CONTACT</div>
        <h2 id="contact-heading" aria-label={cta.title.join(" ")}>
          <span>{cta.title[0]}</span>
          <span>{cta.pledge[0]}<br/>{cta.pledge[1]}</span>
        </h2>
        <p>{cta.instructions[0]}<br/>{cta.instructions[1]}</p>
        <div className={styles.actions}>
          <Link href="/mentoring/inquiry">{cta.button}<Arrow/></Link>
          <Link href="/mentoring/mentors">상담 신청<Arrow/></Link>
        </div>
      </div>
    </section>
    <div className={styles.base}>
      <div className={styles.identity}>
        <a href="#m-intro" aria-label={brand.nameKo+" 처음으로"}><BrandLogo className={styles.logo}/></a>
        <small>© {new Date().getFullYear()} {brand.nameEn}</small>
      </div>
      <address>
        <a href={"tel:"+brand.phone.replaceAll(".","")}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 3h4l2 5-3 3c1.2 2.5 2.6 3.9 5 5l3-3 5 2v4c0 1.4-.8 2.2-2.6 2C10.3 20.2 3.8 13.7 3 5.6 2.8 4 3.8 3 5 3Z"/></svg>
          {brand.phone}
        </a>
        <a href={"mailto:"+brand.email}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="m3 7 9 6 9-6"/></svg>
          {brand.email}
        </a>
      </address>
      <nav aria-label="하단 메뉴">
        <Link href="/mentoring/mentors">멘토링</Link>
        <Link href="/events/learn">교육 자료</Link>
        <Link href="/mentoring/inquiry">프로젝트 의뢰</Link>
        <a href="#m-intro">맨 위로<Arrow/></a>
      </nav>
    </div>
  </footer>;
}
