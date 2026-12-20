import { memberSession, MEMBER_LABEL } from "@/lib/mentoring/member";
import { appointments, choiceKey, choices, ownerOf, validChoice } from "@/lib/mentoring/member-plaza";
import { getStore } from "@/lib/mentoring/store";
import { rateLimiter } from "@/lib/site/rate-limit";

export const dynamic="force-dynamic";
// Anyone can sign up as a company, so cap how fast and how much one account can store.
const writes=rateLimiter(10*60_000);
const MAX_WRITES=120, MAX_CHOICES=400;
function reply(body:unknown,status=200){
  return Response.json(body,{status,headers:{"Cache-Control":"private, no-store",Vary:"Cookie"}});
}

export async function GET(request:Request) {
  try {
    const session=await memberSession();
    if(!session) return reply({member:null});
    const store=getStore();
    if(!store) return reply({error:"storage"},503);
    const owner=ownerOf(session.identity);
    const params = new URL(request.url).searchParams;
    const detailed = params.get("details") === "1";
    const calendar = detailed || params.get("calendar") === "1";
    const [keys,activity]=await Promise.all([
      store.listPlazaKeys(owner),
      calendar&&session.email?appointments(store,session.email):[],
    ]);
    const lists = choices(owner, keys);
    // Keep the map's badge request small. Resolve only this session's saved IDs.
    const details = detailed
      ? await (await import("./workspace")).workspaceItems(lists, activity, store, owner)
      : undefined;
    return reply({
      member:{...session.member,label:MEMBER_LABEL[session.member.role]},owner,
      ...lists, activity, details,
    });
  } catch {return reply({error:"load"},503);}
}

export async function POST(request:Request) {
  // Next's internal URL may use localhost even when the browser opened 127.0.0.1.
  const origin=request.headers.get("origin");
  const host=request.headers.get("host")??new URL(request.url).host;
  const site=request.headers.get("sec-fetch-site");
  if(!request.headers.get("content-type")?.startsWith("application/json")||
     (site&&site!=="same-origin")||
     (origin!=="https://"+host && !(process.env.NODE_ENV!=="production"&&origin==="http://"+host))) {
    return reply({error:"origin"},403);
  }
  const body=await request.json().catch(()=>null);
  if(!validChoice(body?.kind,body?.id)||typeof body?.on!=="boolean") return reply({error:"choice"},400);
  try {
    const session=await memberSession();
    if(!session) return reply({error:"login"},401);
    const owner=ownerOf(session.identity);
    if(body.owner!==owner) return reply({error:"changed"},409);
    if(writes(owner,MAX_WRITES)) return reply({error:"busy"},429);
    const store=getStore();
    if(!store) return reply({error:"storage"},503);
    if(body.on&&(await store.listPlazaKeys(owner)).length>=MAX_CHOICES) return reply({error:"full"},422);
    await store.saveSiteOverride("company",choiceKey(owner,body.kind,body.id),body.on?{}:null);
    return reply({ok:true});
  } catch {return reply({error:"write"},503);}
}
