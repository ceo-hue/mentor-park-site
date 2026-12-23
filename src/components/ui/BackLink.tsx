"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";

type Entry = { index: number; url: string | null };
type History = { currentEntry: Entry | null; entries(): Entry[] };

const nothing = () => () => {};

/** 이 화면 바로 앞에 있던 우리 사이트의 주소. 메일이나 검색에서 바로 들어왔거나 브라우저가 알려 주지 않으면 빈 글자. */
function before() {
  const nav = (window as { navigation?: History }).navigation;
  const now = nav?.currentEntry;
  if (!nav || !now || now.index < 1) return "";
  const last = nav.entries()[now.index - 1]?.url;
  if (!last) return "";
  const url = new URL(last);
  return url.origin === location.origin && url.pathname !== location.pathname ? url.pathname + url.search : "";
}

/**
 * 들어온 화면으로 돌아가는 버튼. places 에 적어 둔 화면에서 왔을 때만 그 이름으로 바꾸고,
 * 그 밖에는 기본 도착지(href)로 간다. 돌아갈 때는 뒤로 가기를 써서 보던 스크롤 자리를 지킨다.
 */
export function BackLink({ href, label, places, className }: {
  href: string; label: string; places: { path: string; label: string }[]; className?: string;
}) {
  const router = useRouter();
  const from = useSyncExternalStore(nothing, before, () => "");
  const place = places.find(p => from.split("?")[0] === p.path);
  return <Link href={place ? from : href} className={className} onClick={e => {
    if (!place || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    router.back();
  }}><span aria-hidden="true">←</span> {place?.label ?? label}</Link>;
}
