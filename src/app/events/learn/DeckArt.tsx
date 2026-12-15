import type { Lesson } from "./lessons";
import s from "./guides.module.css";
import { IrSlide } from "./IrSlide";

function Orbit() {
  return <div className={s.orbit} aria-hidden="true">
    <div className={s.sphere}/>
    <svg viewBox="0 0 300 300" fill="none">
      <g transform="rotate(-28 150 150)" stroke="currentColor">
        <ellipse cx="150" cy="150" rx="168" ry="49" opacity=".4" strokeDasharray="1 4"/>
        <path d="M-9 150a159 42 0 0 0 318 0" strokeWidth="1.3"/>
        <path d="M-9 150q0-18 57-32m204 0q57 14 57 32" opacity=".6"/>
        <circle className={s.star} cx="251" cy="182" r="3.5" fill="white"/>
      </g>
    </svg>
  </div>;
}

export function DeckArt({lesson,index}:{lesson:Lesson; index:number}) {
  const step = lesson.steps[index];
  if (lesson.id === "ir") return <IrSlide index={index} title={step.caption}/>;
  return <div className={s.stack}>
    <div className={s.slide} data-cover="true" key={index}>
      <Orbit/>
      <div className={s.folio}>
        <b>{lesson.output}</b>
        <span>{String(index+1).padStart(2,"0")}　{step.label}</span>
      </div>
      <h2>{step.caption}</h2>
      <p>{step.example}</p>
    </div>
  </div>;
}
