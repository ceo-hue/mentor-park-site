"use client";

import { Orb } from "@/components/ui/Orb";
import OrbitHero, { OrbitHeader } from "../OrbitHero";
import { problem } from "@/motion/content";
import { fly } from "./flight";
import { trackTones } from "./tracks";
import { MethodAnchors, MethodOrbit } from "../scene-03/MethodOrbit";
import { Voyage, VoyageAnchors } from "../scene-04/Voyage";
import styles from "./scene.module.css";

export default function OrbitFlight({ rehearsal = false, withMethod = false }: { rehearsal?: boolean; withMethod?: boolean }) {
  return <div id="m-intro" className={styles.track} data-home={!rehearsal} data-method={withMethod}>
    <OrbitHeader flight rehearsal={rehearsal} />
    <div id="m-problem" className={styles.arrival} aria-hidden="true" />
    {withMethod && <><MethodAnchors /><VoyageAnchors /></>}
    <div data-stage="" className={styles.stage}>
      <OrbitHero planetRenderer={fly} rehearsal={rehearsal} />
      <button className={styles.start} aria-label="SCENE 02 자동으로 보기">
        <span>다음 장면 보기</span><svg aria-hidden="true" viewBox="0 0 16 22" width="14" height="20" fill="none" stroke="currentColor"><path d="M8 1v18m-6-6 6 6 6-6" /></svg>
      </button>
      <div className={styles.narration}>
        <div className={styles.question}>
          <h2>{problem.before.map(line => <span key={line}>{line}</span>)}</h2>
        </div>
        <section className={styles.resolve}>
          <div className={styles.answer}>
            <p className={styles.kicker}>{problem.kicker}</p>
            <h2>{problem.after.map(line => <span key={line}>{line}</span>)}</h2>
          </div>
          <ol className={styles.tracks}>
            {problem.tracks.map((item,i) => <li key={item.key}>
              <div className={styles.caption}>
                <h3 style={{color:trackTones[i]}}>{item.label}</h3>
                <p>{item.question}?</p>
              </div>
            </li>)}
          </ol>
          <a data-jump="" className={styles.action} href={withMethod ? "#m-method" : "/mentoring/site/old/home#m-method"}>멘토링 과정 보기<Orb /></a>
        </section>
      </div>
      {withMethod && <><MethodOrbit /><Voyage /></>}
      <div className={styles.tools}>
        <span>SCENE 02</span>
        <div><i /></div>
        {!rehearsal && <a href="#m-method">진행 과정 ↓</a>}
        {withMethod && <a hidden href="#m-fields">서비스 ↓</a>}
        <button onClick={() => window.scrollTo({top: 0, behavior: "instant"})}>처음으로 ↑</button>
      </div>
    </div>
  </div>;
}
