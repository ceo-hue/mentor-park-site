"use client";

import { method, practices } from "../../content";
import { goToPractice } from "../../scenes/PracticeScene";
import { stops, tones } from "./timeline";
import styles from "./method.module.css";

const story = [
  ["준비한 자료를 함께 살펴보고, 고객이 실제로 겪은 상황을 짚어 봅니다.",
    "“지난번에 당일 예약이 취소됐을 때, 빈 시간을 채우려고 어떻게 하셨나요?”"],
  ["고객이 지금 쓰는 방법을 살펴보고, 무엇을 바꾸면 도움이 될지 가설을 세웁니다.",
    "예약이 취소되자마자 대기 고객에게 알림을 보내면 빈 시간을 더 빨리 채울 수 있을까?"],
  ["가설을 시험하는 데 꼭 필요한 기능을 골라 고객에게 보여 줄 초안을 만듭니다.",
    "원장이 빈 시간을 선택하고 알림을 보내면 대기 고객이 예약을 확정하는 과정을 세 화면에 담습니다."],
  ["실험할 대상과 기간을 정하고, 결과를 판단할 기준을 세웁니다.",
    "미용실 세 곳에서 일주일간 알림을 보냅니다. 빈 시간에 새 예약이 잡히기까지 걸린 시간을 기존 방식과 비교합니다."],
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
        <h2>{method.title}</h2>
        <div className={styles.pages}>
          {method.steps.map(({step,title},i) =>
            <article data-chapter="" key={step}>
              <h3>{title}</h3>
              <p>{story[i][0]}</p>
              <aside>
                <b>가상 사례 <i/> 1인 미용실 예약 서비스</b>
                <p>{story[i][1]}</p>
              </aside>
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
    <section data-fields="" className={styles.fields} aria-label="지원 분야 선택">
      <h2>어떤 도움이 필요하신가요?</h2>
      <div className={styles.worlds}>
        {practices.map(({id,title},i) =>
          <button type="button" key={id} onClick={()=>goToPractice(id)} style={{"--tone":tones[i]} as React.CSSProperties}>
            <span data-planet="" aria-hidden="true" />
            <b>{i===2 ? "바이브 코딩 · MVP" : title} <i aria-hidden="true">↗</i></b>
          </button>)}
      </div>
    </section>
  </div>;
}
