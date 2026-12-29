import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { setPlace, useNear } from "./place";
import type { Place } from "../support/near";
import s from "./plaza.module.css";
import m from "./map.module.css";

/** 내 위치 고르기: 시·도 다음에 시·군·구 */
export function PlacePicker({ place, close, done }: { place?: Place; close: () => void; done: (place?: Place) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const near = useNear(true);
  const [region, setRegion] = useState(place?.region ?? "");
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  const list = near && region ? near.districtsOf(region) : [];
  function choose(next?: Place) { setPlace(next); done(next); dialog.current?.close(); }
  return <dialog ref={dialog} className={s.modal + " " + m.picker} aria-label="내 위치" onClose={close} onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
    <div>
      <button type="button" className={s.close} aria-label="닫기" onClick={() => dialog.current?.close()}><Icon name="close"/></button>
      <h2>내 위치</h2>
      <p>이 기기에만 저장</p>
      {!near ? <p role="status">불러오는 중…</p> : <>
        <div role="group" aria-label="시·도">{near.regions.map(r => <button type="button" key={r} aria-pressed={r === region}
          onClick={() => near.districtsOf(r).length ? setRegion(r) : choose({ region: r, district: "" })}>{r}</button>)}</div>
        {!!list.length && <><h3>{region}</h3>
          <div role="group" aria-label={region + " 시·군·구"}>{list.map(d => <button type="button" key={d} aria-pressed={place?.region === region && place.district === d}
            onClick={() => choose({ region, district: d })}>{d}</button>)}</div></>}
      </>}
      {place && <button type="button" className={m.forget} onClick={() => choose()}>내 위치 지우기</button>}
    </div>
  </dialog>;
}
