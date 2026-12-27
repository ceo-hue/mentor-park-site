import type { Store } from "@/lib/mentoring/stores/shared";
import { ifMissing } from "@/lib/mentoring/store";
import { firstDay, rankWords, type SearchCount } from "@/lib/support/searches";

const DAYS = 30;

/** 지원사업 검색창에 적힌 말 (최근 30일). 누가 찾았는지는 기록하지 않는다 */
export async function SearchWords({ store }: { store: Store }) {
  const rows = await store.listSearches(firstDay(DAYS)).catch(ifMissing(null)).catch(() => undefined);
  if (rows === undefined) return <p role="alert">검색 기록을 읽지 못했습니다. 잠시 후 다시 시도해 주세요.</p>;
  return <SearchWordsView rows={rows} />;
}

export function SearchWordsView({ rows }: { rows: SearchCount[] | null }) {
  const { missed, popular } = rankWords(rows ?? []);
  return <section className="motion-surface p-5 text-slate-900" aria-label="지원사업 검색어">
    <h3 className="font-extrabold">지원사업 검색어 <span className="text-sm font-semibold text-slate-600">최근 {DAYS}일</span></h3>
    {!rows ? <p className="mt-2 text-sm text-slate-600">Supabase에서 support_searches.sql을 실행하면 기록이 시작됩니다.</p>
      : <div className="mt-3 grid gap-5 sm:grid-cols-2">
        {([["못 찾은 말", missed], ["많이 찾은 말", popular]] as const).map(([title, list]) => <div key={title}>
          <h4 className="text-sm font-bold text-slate-600">{title}</h4>
          {list.length ? <ol className="mt-2 text-sm">{list.map(w => <li key={w.words} className="flex justify-between gap-3 border-t border-slate-100 py-2">
            <span className="min-w-0 break-words font-semibold">{w.words}</span>
            <span className="shrink-0 tabular-nums text-slate-600">{w.times.toLocaleString("ko-KR")}번{!!w.found && ` · 결과 ${w.found.toLocaleString("ko-KR")}건`}</span></li>)}</ol>
            : <p className="mt-2 text-sm text-slate-600">기록 없음</p>}
        </div>)}
      </div>}
  </section>;
}
