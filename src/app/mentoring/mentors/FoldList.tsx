"use client";

import { useId, useState, type ReactNode } from "react";
import { Saturn } from "@/components/ui/toggles/Marks";

/** 접었을 때 보이는 줄 수. 아래 nth-child(n+4)와 같이 바꾼다 */
const SHOWN = 3;

/**
 * 멘토 프로필의 긴 목록(<ul>)을 휴대폰에서만 앞 3줄로 접는다. 누르면 나머지가 펼쳐진다.
 * 접힌 줄도 페이지에는 그대로 있어 검색에 걸리고, 넓은 화면에서는 처음부터 모두 보인다.
 * 4줄까지는 접지 않는다 (한 줄 때문에 버튼을 누르게 하지 않는다).
 */
export function FoldList({ name, count, children }: { /** 무엇의 목록인지: "경력" */ name: string; count: number; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  if (count <= SHOWN + 1) return children;
  return (
    <>
      <div id={id} className={open ? undefined : "max-sm:[&>ul>li:nth-child(n+4)]:hidden"}>{children}</div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((x) => !x)}
        className="mt-2 flex min-h-11 w-full items-center justify-center gap-2.5 text-[15px] font-bold text-planet-ink sm:hidden"
      >
        {open ? `${name} 접기` : `${name} ${count - SHOWN}개 더 보기`}
        <Saturn size={26} />
      </button>
    </>
  );
}
