import { publicBoards } from "@/lib/support/special-feeds";
import Link from "next/link";
import { koreaMinute } from "@/app/support/catalog";
import type { Store, SupportFeed } from "@/lib/mentoring/stores/shared";
import { SearchWords } from "./SearchWords";
import { CAP, MODEL, WON, totals } from "@/lib/support/grant-budget";

const number = (n:number) => n.toLocaleString("ko-KR");
const price = (micros:number) => (micros/WON).toLocaleString("ko-KR",{ maximumFractionDigits:2 })+"원";
const monthLabel = (s:string) => s.slice(0,4)+"년 "+Number(s.slice(4))+"월";
const messages: Record<string,string> = {
  budget:"월 예산 도달 · 신규 분석 보류", "missing key":"Claude 키 미설정", deadline:"시간 제한으로 일부 대기",
  unverified:"원문 대조 필요", "request failed":"분석 요청 실패", "HTTP 429":"호출 한도 초과",
};

export async function SupportUsage({store,month}:{store:Store;month?:string}) {
  const feed = await store.getSupportFeed().catch(()=>undefined);
  if (feed === undefined) return <p role="alert">수집 기록을 읽지 못했습니다. 잠시 후 다시 시도해 주세요.</p>;
  // K-Startup은 예약 수집과 따로 1시간마다 받는다
  const live = process.env.KSTARTUP_API_KEY ? (await (await import("@/lib/support/catalog-server")).supportCatalog()).programs.filter(p=>p.attachmentKey?.startsWith("kstartup:")).length : 0;
  return <div className="space-y-5"><UsageView live={live} feed={feed} month={month} current={koreaMinute().slice(0,6)}/><SearchWords store={store}/></div>;
}

export function UsageView({feed,month,current,live=0}:{feed:SupportFeed|null;live?:number;month?:string;current:string}) {
  const usage = feed?.usage ?? {};
  const days = Object.keys(usage).sort().reverse();
  const months = [...new Set([current,...days.map(d=>d.slice(0,6))])];
  const selected = month && months.includes(month) ? month : current;
  const total = totals(usage,selected);
  const left = Math.max(0,CAP-total.cost-total.held);
  const percent = 100*(1-left/CAP);
  const ai = feed?.report.claude;
  const docs = feed?.report.attachments;
  const missing = [!process.env.ANTHROPIC_API_KEY?.trim() && "Claude 키",
    !process.env.CRON_SECRET && "예약 실행 인증값"].filter(Boolean);
  const sources = {bizinfo:{name:"기업마당"},kstartup:{name:"K-Startup"},...publicBoards};
  return <div className="space-y-5 text-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-extrabold">지원사업 AI 사용량</h2>
      <nav className="relative flex flex-wrap gap-2" aria-label="조회 월">{months.map(m=>
        <Link key={m} aria-current={m===selected?"page":undefined} href={"/mentoring/site?tab=support-ai&month="+m}
          className={"rounded-full px-4 py-2 text-sm font-bold "+(m===selected?"bg-blue-700 text-white":"bg-white text-blue-800")}>{monthLabel(m)}</Link>)}</nav>
    </div>
    {!!missing.length && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">자동 분석을 시작하려면 {missing.join(", ")} 설정이 필요합니다.</p>}
    <section className="motion-surface space-y-4 p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-slate-600">월간 토큰 비용</p>
          <strong className="text-3xl font-black text-blue-700">{price(total.cost)}</strong> <span className="text-sm">/ 월 {price(CAP)}</span></div>
        <p className="text-sm font-bold">남은 예산 {price(left)}</p>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-slate-100" role="meter" aria-label="예산 사용률" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <div className={"h-full rounded-full "+(percent>=90?"bg-amber-500":"bg-blue-600")} style={{width:percent+"%"}}/>
      </div>
      {total.held>0 && <p className="text-sm text-amber-800">예약 또는 응답 미확인 {price(total.held)} · 중복 지출 방지를 위해 남은 예산에서 차감했습니다.</p>}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{([["입력 토큰",total.input],["출력 토큰",total.output],["API 요청",total.requests],["이미지 판독 요청",total.scans]] as const).map(([name,n])=>
        <div className="rounded-xl bg-slate-50 p-4" key={name}><dt className="text-xs font-semibold text-slate-600">{name}</dt><dd className="mt-2 text-xl font-extrabold">{number(n)}</dd></div>)}</dl>
      <p className="text-xs leading-5 text-slate-600">공고 자동 분석 · {MODEL} · 1달러 1,500원 환산 · 매월 1일 초기화<br/>검색 상담, 서버 비용, 세금 제외</p>
    </section>
    <div className="motion-surface p-5">
      <h3 className="font-extrabold">최근 수집 결과</h3>
      <p className="mt-2 text-sm text-slate-600">{feed ? new Date(feed.updated_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"}) : "아직 실행 기록이 없습니다."}</p>
      <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        {Object.entries(sources).map(([key,source])=>{
          const result=feed?.report[key];
          const enabled=key==="bizinfo" ? !!process.env.BIZINFO_API_KEY : key==="kstartup" ? !!process.env.KSTARTUP_API_KEY : process.env.SUPPORT_PUBLIC_FEEDS==="on";
          return <li key={key} className="flex justify-between gap-2 rounded-xl bg-slate-50 p-3">
            <span>{source.name}</span>
            <strong className={result?.error?"text-amber-800":"text-blue-800"}>
              {!enabled?"미설정":key==="kstartup"&&!result?.ok?(live?live+"건 · 1시간마다":"응답 없음"):!result?"수집 전":!result.ok?"수집 실패"+(result.error?" · "+result.error:""):result.count+"건"+(result.error?" · "+result.error:"")}
            </strong>
          </li>;
        })}
      </ul>
      {docs && <p className="mt-2 text-sm">첨부 확인 {docs.count}건 · 확인 대기 {docs.pending ?? 0}건</p>}
      {ai && <p className="mt-2 text-sm">분석 완료 {ai.count}건 · 대기 {ai.pending ?? 0}건 · 검증 제외 항목이 있는 공고 {ai.rejected ?? 0}건</p>}
      {ai?.error && <p className="mt-2 text-sm font-bold text-amber-800">{messages[ai.error] ?? ai.error}</p>}
    </div>
    <section className="motion-surface overflow-auto p-5">
      <h3 className="mb-3 font-extrabold">일별 사용량</h3>
      {!days.some(d=>d.startsWith(selected)) ? <p className="text-sm text-slate-600">이달에는 기록된 사용량이 없습니다.</p> :
        <table className="w-full min-w-[480px] text-right text-sm tabular-nums">
          <thead><tr className="text-slate-600">{["일자","요청","입력 토큰","출력 토큰","비용"].map(label=><th className="py-3" key={label}>{label}</th>)}</tr></thead>
          <tbody>{days.filter(d=>d.startsWith(selected)).map(d=>{
            const u=totals(usage,d);
            return <tr key={d} className="border-t border-slate-100"><th className="py-3">{d.slice(4,6)}.{d.slice(6)}</th>
              <td>{number(u.requests)}</td><td>{number(u.input)}</td><td>{number(u.output)}</td><td>{price(u.cost)}</td></tr>;
          })}</tbody>
        </table>}
    </section>
  </div>;
}
