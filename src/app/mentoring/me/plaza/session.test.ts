import { afterEach, expect, it, vi } from "vitest";
import { setCompanySession } from "@/lib/mentoring/company-access";
import { GET, POST } from "./route";

// Independent browser cookie jars using the application's normal company session signatures.
const browser = vi.hoisted(() => ({ cookies: new Map<string,string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (key:string, value:string) => browser.cookies.set(key,value),
    get: (key:string) => browser.cookies.has(key) ? { value:browser.cookies.get(key) } : undefined,
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("두 기업 로그인 세션은 같은 계정의 관심과 신청 내역만 공유한다",async()=>{
  vi.stubEnv("SUPABASE_URL","https://database.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY","test-only");
  vi.stubEnv("MENTOR_LOGIN_SECRET","test-only");
  const keys = new Set<string>();
  const email="founder@example.test";
  const origin="https://onair.example.test";
  const url=origin+"/mentoring/me/plaza?calendar=1";
  const read=async()=> (await GET(new Request(url))).json();
  const update=(owner:string,on:boolean)=>POST(new Request(url,{
    method:"POST",headers:{origin,"Content-Type":"application/json"},
    body:JSON.stringify({owner,kind:"liked",id:"event:summer",on}),
  }));
  // Only the remote database is simulated. Exercise both PostgREST URL generation and session lookup.
  vi.stubGlobal("fetch",async(input:string,init:RequestInit)=>{
    const {pathname,searchParams:q}=new URL(input);
    if(pathname.endsWith("/site_overrides")){
      if(init.method==="POST"){
        const entry=JSON.parse(String(init.body));
        expect(entry.kind).toBe("company");
        expect(entry.key).not.toContain(email);
        keys.add(entry.key);
      }else if(init.method==="DELETE"){
        keys.delete(q.get("key")!.slice(3));
      }else{
        expect(q.get("kind")).toBe("eq.company");
        const match=q.get("key")!;
        expect(match).toMatch(/^like\.plaza:[a-f0-9]{64}:\*$/);
        return Response.json([...keys].filter(key=>key.startsWith(match.slice(5,-1))).map(key=>({key})));
      }
    }
    if(pathname.endsWith("/mentor_inquiries")&&q.get("email")==="ilike."+email){
      return Response.json([{email,mentor:"mentor",status:"requested",details:{event:"summer"}}]);
    }
    return Response.json([]);
  });
  const pc=new Map<string,string>(), mobile=new Map<string,string>();
  browser.cookies=pc;
  await setCompanySession(email);
  const {owner}=await read();
  expect(owner).toBeTruthy();
  expect((await update(owner,true)).status).toBe(200);
  browser.cookies=mobile;
  expect(await read()).toEqual({member:null});
  await setCompanySession(email.toUpperCase());
  expect(await read()).toMatchObject({liked:["event:summer"],activity:[{event:"summer"}]});
  browser.cookies=new Map();
  await setCompanySession("other@example.test");
  expect(await read()).toMatchObject({liked:[],activity:[]});
  browser.cookies=mobile;
  expect((await update(owner,false)).status).toBe(200);
  browser.cookies=pc;
  expect(await read()).toMatchObject({liked:[],activity:[{event:"summer"}]});
});
