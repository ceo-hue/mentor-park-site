import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Institution } from "../support/institutions/institutions";
import type { Place } from "../support/near";
import { Icon } from "./Icon";
import { OrgMark } from "./OrgMark";
import { useAtlas } from "./useAtlas";
import c from "./sections.module.css";
import o from "./orgs.module.css";

/** 지원사업의 검색창. 공고를 거르면서, 지역과 기관은 지도에서 바로 찾아간다 */
export function MapSearch({ value, onChange, toPlace, toOrg }: {
  value: string; onChange: (text: string) => void; toPlace: (place: Place) => void; toOrg: (org: Institution) => void;
}) {
  const [open, setOpen] = useState(false), [at, setAt] = useState(-1), [used, setUsed] = useState(false);
  const box = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), id = useId();
  const atlas = useAtlas(used);
  const found = useMemo(() => {
    if (!open || !atlas) return { spots: [], orgs: [] as Institution[] };
    return { spots: atlas.seekSpots(value, 4), orgs: atlas.seekOrgs(atlas.list, value) };
  }, [open, atlas, value]);
  const orgs = found.orgs.slice(0, 40), total = found.spots.length + orgs.length, shown = open && total > 0;
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away); document.addEventListener("focusin", away);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("focusin", away); };
  }, [open]);
  useEffect(() => { if (at >= 0) document.getElementById(id + at)?.scrollIntoView({ block: "nearest" }); }, [at, id]);

  function pick(i: number) {
    setOpen(false); setAt(-1); field.current?.blur();
    if (i < found.spots.length) toPlace({ region: found.spots[i].region, district: found.spots[i].district });
    else toOrg(orgs[i - found.spots.length]);
  }
  function key(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape" && shown) { e.preventDefault(); setOpen(false); setAt(-1); }
    else if (shown && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); setAt((at + (e.key === "ArrowDown" ? 1 : at < 0 ? 0 : -1) + total) % total); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (shown && at >= 0) pick(at); else { setOpen(false); field.current?.blur(); }
    }
  }
  const option = (i: number) => ({ id: id + i, role: "option", "aria-selected": at === i, onClick: () => pick(i), onPointerMove: () => { if (at !== i) setAt(i); } });
  return <div ref={box} className={o.search}>
    <label className={c.toolSearch}>
      <Icon name="search" size={18}/>
      <input ref={field} type="search" role="combobox" aria-label="지원사업 검색" placeholder="사업명·기관·지역 검색" value={value} maxLength={60} enterKeyHint="search" autoComplete="off"
        aria-expanded={shown} aria-controls={id} aria-autocomplete="list" aria-activedescendant={shown && at >= 0 ? id + at : undefined}
        onFocus={() => { setUsed(true); if (value) setOpen(true); }} onClick={() => { if (value) setOpen(true); }} onKeyDown={key}
        onChange={e => { setUsed(true); setOpen(true); setAt(-1); onChange(e.target.value); }}/>
    </label>
    {shown && <div id={id} role="listbox" aria-label="지도에서 찾기" className={o.found}>
      {!!found.spots.length && <div role="group" aria-label="지역"><h3>지역</h3>
        {found.spots.map((s, i) => <div key={s.label} {...option(i)}><i><Icon name="pin" size={19}/></i><span><b>{s.label}</b></span></div>)}</div>}
      {!!orgs.length && <div role="group" aria-label="기관"><h3>기관 <b>{found.orgs.length}곳</b></h3>
        {orgs.map((g, k) => { const p = atlas!.placeOf(g); return <div key={g.id} {...option(found.spots.length + k)}><OrgMark cat={g.cat}/><span><b>{g.name}</b><small>{[p ? p.region + (p.district && " " + p.district) : g.region, g.cat].filter(Boolean).join(" · ")}</small></span></div>; })}</div>}
    </div>}
  </div>;
}
