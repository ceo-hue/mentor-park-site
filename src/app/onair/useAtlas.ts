import { useEffect, useSyncExternalStore } from "react";
import type { Entry } from "../support/catalog";
import { instKey, loadDirectory, type Institution } from "../support/institutions/institutions";

type Seek = typeof import("../support/institutions/seek");
export type Atlas = Seek & { list: Institution[]; /** 그 기관이 주관하거나 운영하는 공고 */ workOf: (org: Institution, notices: Entry[]) => Set<string> };
let kept: Atlas | undefined;

async function load(): Promise<Atlas> {
  const [seek, dir, { loadGraph }] = await Promise.all([import("../support/institutions/seek"), loadDirectory(), import("../support/relations")]);
  const graph = await loadGraph();
  return { ...seek, list: dir?.institutions ?? [], workOf(org, notices) {
    const key = instKey(org.name);
    return new Set(notices.filter(p => {
      const role = graph?.roleOf(p), named = [role?.lead, ...role?.runs.map(r => r.org) ?? []];
      return named.some(o => o && (o.site === org.id || instKey(o.name) === key)) || [p.host, p.agency].some(name => name && instKey(name) === key);
    }).map(p => "support:" + p.id));
  } };
}

const listeners = new Set<() => void>();
const listen = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };
let coming: Promise<void> | undefined;

/** 기관 자료와 지도의 이름들. 처음 필요할 때 한 번만 받아 검색창과 지도가 함께 쓴다 */
export function useAtlas(on: boolean) {
  const atlas = useSyncExternalStore(listen, () => kept, () => undefined);
  useEffect(() => {
    if (!on || atlas) return;
    // 받지 못했으면 다음에 필요할 때 다시 받는다
    coming ??= load().then(next => { if (next.list.length) { kept = next; listeners.forEach(tell => tell()); } }).catch(() => {}).finally(() => { coming = undefined; });
  }, [on, atlas]);
  return atlas;
}
