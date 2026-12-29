import { useEffect, useRef, type RefObject } from "react";
import { Icon } from "./Icon";
import f from "./search.module.css";

/**
 * 광장 검색창. PC는 메뉴 바로 아래, 휴대폰은 아래 탭 바로 위에 열린다.
 * 휴대폰 자판이 올라오면 자판 위로 따라 올라간다.
 */
export function SearchBox({input, query, search, close}: {
  input: RefObject<HTMLInputElement | null>; query: string; search: (text: string) => void; close: () => void;
}) {
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const lift = () => {
      const covered = window.innerHeight - view.height - view.offsetTop;
      const el = box.current;
      if (!el) return;
      // 주소줄이 접히는 정도의 작은 차이는 자판으로 보지 않는다
      el.toggleAttribute("data-keyboard", covered > 120);
      el.style.setProperty("--keyboard", Math.max(0, covered) + "px");
    };
    lift();
    view.addEventListener("resize", lift);
    view.addEventListener("scroll", lift);
    return () => { view.removeEventListener("resize", lift); view.removeEventListener("scroll", lift); };
  }, []);
  return <form ref={box} className={f.box} role="search"
    onSubmit={e => { e.preventDefault(); search(input.current?.value ?? ""); input.current?.blur(); }}
    onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); close(); } }}>
    <div className={f.field}>
      <Icon name="search" size={20}/>
      <input type="search" enterKeyHint="search" ref={input} placeholder="지원사업, 글, 멘토 검색" aria-label="광장 통합 검색"
        defaultValue={query} maxLength={100} onChange={e => search(e.target.value)}/>
      <button type="button" aria-label="검색 닫기" onClick={close}><Icon name="close" size={18}/></button>
    </div>
  </form>;
}
