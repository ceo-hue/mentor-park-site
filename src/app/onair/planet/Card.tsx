import { useState, type ReactNode } from "react";
import { PlacePicker } from "../PlacePicker";
import { placeName, usePlace } from "../place";
import { Book, Glyph, Icon, Open } from "./kit";
import s from "./planet.module.css";

/** 그림 카드 하나. 그림은 종류, 글은 받는 것과 지역 */
export function Card({ id, art, href, act, top, title, text, foot }: { id: string; art: string; href: string; act: () => void; top: ReactNode; title: string; text?: string; foot?: ReactNode }) {
  return <article className={s.card} data-card={id}>
    <Icon art={art}/>
    <Open href={href} act={act}><small>{top}</small><strong>{title}</strong>{text && <span className={s.gain}>{text}</span>}{foot && <span className={s.at}>{foot}</span>}</Open>
    <Book id={id} title={title}/>
  </article>;
}

/** 내 위치를 고르면 가까운 곳부터 놓인다 */
export function NearButton() {
  const place = usePlace(), [asking, setAsking] = useState(false);
  return <><button type="button" className={s.mine} data-on={!!place || undefined} onClick={() => setAsking(true)}><Glyph name="aim"/>{place ? placeName(place) : "내 위치"}</button>
    <span className={s.borrow}>{asking && <PlacePicker place={place} close={() => setAsking(false)} done={() => {}}/>}</span></>;
}
