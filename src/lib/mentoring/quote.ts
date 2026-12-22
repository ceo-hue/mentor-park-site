import { todayKST } from "./config";

/**
 * 프로젝트 의뢰의 견적. 의뢰의 details.quote에 저장하고 운영 화면과 의뢰인의 '내 의뢰'가 같이 쓴다.
 * 보낸 견적은 고치지 않는다. 다시 보내면 차수(no)가 올라가고 이전 견적은 past에 남는다.
 */
export const QUOTE_STATUS_LABEL={sent:"확인 필요",approved:"승인",changes:"수정 요청",withdrawn:"회수"} as const;
export type QuoteStatus=keyof typeof QUOTE_STATUS_LABEL;
export type QuoteItem={name:string;amount:number};
export type QuoteBody={
  items:QuoteItem[];
  /** add: 공급가액에 10%를 더한다. none: 부가세 없음 */
  vat:"add"|"none";
  /** 유효기간 YYYY-MM-DD (그날까지) */
  valid:string;
  memo:string;
};
export type QuoteRound=QuoteBody&{
  no:number; status:QuoteStatus; sentAt:string;
  decidedAt?:string; decidedBy?:string; request?:string;
};
export type ProjectQuote=QuoteRound&{
  /** 동시에 저장할 때 먼저 저장한 것만 남기기 위한 번호 */
  version:number;
  past?:QuoteRound[];
};

export const MAX_QUOTE_ITEMS=15;
export const QUOTE_NAME_LIMIT=80;
export const QUOTE_MEMO_LIMIT=1000;
export const QUOTE_REQUEST_LIMIT=500;
/** 영업 보드의 금액 한도와 같다 */
export const MAX_QUOTE_AMOUNT=100_000_000_000;
const MAX_PAST=20;

export const krw=(n:number)=>n.toLocaleString("ko-KR")+"원";

/** 입력 칸의 금액. 쉼표와 '원'은 무시하고, 할인 항목은 -로 적는다. 숫자가 아니면 null */
export function parseAmount(raw:string):number|null {
  const text=raw.replace(/[,\s원]/g,"");
  const n=Number(text);
  return /^-?\d+$/.test(text)&&Math.abs(n)<=MAX_QUOTE_AMOUNT?n:null;
}

export function quoteTotal({items,vat}:Pick<QuoteBody,"items"|"vat">) {
  const supply=items.reduce((sum,item)=>sum+item.amount,0);
  const tax=vat==="add"?Math.floor(supply/10):0;
  return {supply,tax,total:supply+tax};
}

const realDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&
  new Date(value).toISOString().slice(0,10)===value;

/** 운영 화면에서 온 값을 확인한다 */
export function readQuote(form:FormData,today=todayKST()):QuoteBody|{error:string} {
  const names=form.getAll("item").map(v=>String(v).trim());
  const amounts=form.getAll("amount").map(v=>String(v).trim());
  const rows=names.map((name,i)=>({name,raw:amounts[i]??""})).filter(row=>row.name||row.raw);
  if(!rows.length) return {error:"견적 항목을 한 개 이상 적어 주세요."};
  if(rows.length>MAX_QUOTE_ITEMS) return {error:`견적 항목은 ${MAX_QUOTE_ITEMS}개까지 적을 수 있습니다.`};
  const items:QuoteItem[]=[];
  for(const {name,raw} of rows){
    const amount=parseAmount(raw);
    if(!name||name.length>QUOTE_NAME_LIMIT||amount===null) return {error:"항목마다 이름과 금액을 확인해 주세요. 금액은 원 단위 숫자입니다."};
    items.push({name,amount});
  }
  const vat=form.get("vat")==="add"?"add":form.get("vat")==="none"?"none":null;
  if(!vat) return {error:"부가세를 선택해 주세요."};
  const {supply}=quoteTotal({items,vat});
  if(supply<=0||supply>MAX_QUOTE_AMOUNT) return {error:"견적 합계를 확인해 주세요."};
  const valid=String(form.get("valid")??"");
  if(!realDate(valid)||valid<today) return {error:"유효기간은 오늘이나 그 뒤로 정해 주세요."};
  const memo=String(form.get("memo")??"").trim();
  if(memo.length>QUOTE_MEMO_LIMIT) return {error:`안내는 ${QUOTE_MEMO_LIMIT}자까지 적을 수 있습니다.`};
  return {items,vat,valid,memo};
}

function round(q:ProjectQuote):QuoteRound {
  const {no,status,sentAt,decidedAt,decidedBy,request,items,vat,valid,memo}=q;
  return {no,status,sentAt,decidedAt,decidedBy,request,items,vat,valid,memo};
}

export function sendQuote(prev:ProjectQuote|undefined,body:QuoteBody,at:string):ProjectQuote {
  return {...body,no:(prev?.no??0)+1,version:(prev?.version??0)+1,status:"sent",sentAt:at,
    ...(prev?{past:[...(prev.past??[]),round(prev)].slice(-MAX_PAST)}:{})};
}

export const quoteExpired=(q:Pick<QuoteRound,"status"|"valid">,today=todayKST())=>q.status==="sent"&&q.valid<today;

/** 의뢰인에게 보일 견적. 이전 차수와 처리한 사람은 넣지 않는다 */
export function quoteView(q:ProjectQuote|undefined) {
  if(!q) return undefined;
  if(q.status==="withdrawn") return {status:q.status,no:q.no};
  const {no,version,status,items,vat,valid,memo,sentAt,decidedAt,request}=q;
  return {no,version,status,items,vat,valid,memo,sentAt,decidedAt,request,expired:quoteExpired(q),...quoteTotal(q)};
}
