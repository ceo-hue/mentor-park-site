import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import type { Place } from "../support/near";
import { kmText, useNear, usePlace } from "./place";
import s from "./where.module.css";

const SpotMap = dynamic(() => import("./SpotMap"), { ssr: false });
const textOf = (p: Place) => [p.region, p.district].filter(Boolean).join(" ");

/** 상세 내용 안의 지도 칸. 주소를 알면 주소와 길 찾기를, 모르면 지역을 적는다 */
export function Where({ spots, address }: { spots: Place[]; address?: string }) {
  const me = usePlace(), one = spots.length === 1 ? spots[0] : undefined, near = useNear(!!me && !!one?.district);
  const km = near && me && one ? near.distance(me, one) : undefined, here = !!me && one?.region === me.region && one.district === me.district;
  if (!spots.length) return null;
  // 지도의 이름표와 같은 말은 되풀이하지 않는다
  const plain = !address && !!one && !one.district && !here && km === undefined;
  return <section className={s.where} aria-label="위치">
    <div><SpotMap spots={spots} name={one ? one.district || one.region : ""}/></div>
    {!plain && <p><strong>{address || spots.map(textOf).join(" · ")}</strong>{here ? <small>내 지역</small> : km !== undefined && <small>내 위치에서 약 {kmText(km)}</small>}
      {address && <a href={"https://map.naver.com/p/search/" + encodeURIComponent(address.replace(/\s*\(.*$/, ""))} target="_blank" rel="noreferrer">길 찾기 ↗</a>}</p>}
  </section>;
}

/** 지도 칸(Where)이 든 펼친 내용. 넓으면 지도가 오른쪽에 선다. wide: 위치가 고르는 까닭인 곳은 지도를 크게 */
export const Beside = ({ wide, children }: { wide?: boolean; children: ReactNode }) =>
  <div className={s.room}><div className={s.beside} data-wide={wide || undefined}>{children}</div></div>;
