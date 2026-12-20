import { renderEvidence } from "@/lib/support/documents";
import { findEvidence } from "../find";

export const maxDuration = 60;
const inFlight = new Map<string, Promise<Uint8Array | undefined>>();

export async function GET(request: Request) {
  const match = await findEvidence(new URL(request.url).searchParams);
  if (!match) return new Response(null, {status:404});
  const { notice, source } = match;
  const key = source.hash + "-" + source.page;
  let render = inFlight.get(key);
  if (!render) {
    if (inFlight.size >= 3) return new Response(null, {status:503});
    render = renderEvidence(notice, source, AbortSignal.timeout(48000)).finally(()=>inFlight.delete(key));
    inFlight.set(key, render);
  }
  const image = await render.catch(()=>undefined);
  if (!image) return new Response(null, {status:502});
  return new Response(new Uint8Array(image), {headers:{
    "Content-Type":"image/jpeg", "Cache-Control":"public, max-age=3600, s-maxage=86400",
    "X-Content-Type-Options":"nosniff",
  }});
}
