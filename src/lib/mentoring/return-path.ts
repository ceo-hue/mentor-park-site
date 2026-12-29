// Carry only public navigation through login. Never forward invitation codes, tokens or account actions.
const publicRoute = /^\/(?:onair|universe(?:\/(?:mentor|event|pmf|support|investor|project))?|support(?:\/investors)?|events\/[\w-]+|pmf\/[\w-]+|mentoring(?:\/inquiry|\/mentors(?:\/[\w-]+(?:\/inquiry)?)?)?)?$/;

/** 갈 곳을 정하지 않고 로그인하면 여는 화면: 광장의 MY */
export const myHref = "/?tab=calendar";

export function returnPath(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 1800 || !value.startsWith("/") ||
      /[\\\u0000-\u001f\u007f]/.test(value) || value.startsWith("//")) return;
  if (!publicRoute.test(value.split(/[?#]/,1)[0])) return;
  const url = new URL(value,"https://onair.invalid");
  const keep = new URLSearchParams();
  for (const key of ["tab","group","edit","notice","firm","post","program","resume"]) {
    const v=url.searchParams.get(key);
    if (v && /^[a-zA-Z0-9_-]{1,70}$/.test(v)) keep.set(key,v);
  }
  url.search=keep.toString();
  if (!/^#[\w-]{1,80}$/.test(url.hash)) url.hash="";
  return url.pathname + url.search + url.hash;
}

export function withReturn(path:string, value:unknown) {
  const next=returnPath(value);
  return next ? path+(path.includes("?")?"&":"?")+"next="+encodeURIComponent(next) : path;
}

export function memberDestination(request:Request, expired=false) {
  const next=returnPath(new URL(request.url).searchParams.get("next"));
  return new URL(expired ? withReturn("/mentoring/login?expired=1", next) : next ?? myHref, request.url);
}
