"use client";

import { Orb } from "@/components/ui/Orb";
import { method } from "../../content";
import { destinations } from "../scene-04/route";
import { stops, tones } from "./timeline";
import styles from "./method.module.css";

const story = [
  "고객이 최근에 문제를 겪었을 때 어떻게 대처했는지 살펴봅니다.",
  "고객이 지금 쓰는 방법을 바꿀 이유가 무엇인지 가설을 세웁니다.",
  "가설을 확인하는 데 꼭 필요한 기능부터 만듭니다.",
  "고객의 어떤 행동을 보고 다음 단계를 결정할지 정합니다.",
];
const anchor = (i: number) => i === 0 ? "m-method" : "m-method-" + (i + 1);

export function MethodAnchors() {
  return <div data-journey="" className={styles.anchors} aria-hidden="true">
    {stops.map((stop,i) => <div key={i} id={anchor(i)} style={{top:stop * 100 + "%"}} />)}
    <div id="m-fields" style={{ top:"100%" }} />
  </div>;
}

export function MethodOrbit() {
  return <div data-orbits="" className={styles.layer}>
    <section data-process="" className={styles.process} aria-label={method.title}>
      <div data-system="" className={styles.system} aria-hidden="true">
        <strong data-team="">창업팀</strong>
      </div>
      <div className={styles.copy}>
        <h2><span data-mentor-mark="" aria-hidden="true" />{method.title}</h2>
        <div className={styles.pages}>
          {method.steps.map(({step,title},i) =>
            <article data-chapter="" key={step}>
              <h3>{title}</h3>
              <p>{story[i]}</p>
            </article>)}
        </div>
      </div>
      <nav className={styles.steps} aria-label="멘토링 단계 선택">
        {method.steps.map(({step,title,key},i) =>
          <a key={step} href={"#"+anchor(i)} aria-label={step+" "+title} style={{"--tone":tones[i]} as React.CSSProperties}>
            <span>{step}</span><b>{title}</b><em>{key}</em>
          </a>)}
      </nav>
    </section>
    <section data-fields="" className={styles.fields} aria-label="서비스 선택">
      <h2>어떤 도움이 필요하신가요?</h2>
      <div className={styles.worlds}>
        {destinations.map(({id,title},i) =>
          <a key={id} href={"#"+id} style={{"--tone":tones[i]} as React.CSSProperties}>
            <span data-planet="" aria-hidden="true" />
            <b>{title}</b>
          </a>)}
      </div>
    </section>
  </div>;
}
