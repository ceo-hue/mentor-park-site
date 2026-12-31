import { buildings, roomsOf } from "@/lib/support/spaces";

export const maxDuration = 60;

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams, id = query.get("building");
  if (!id || !/^\d{1,9}$/.test(id)) return new Response(null, { status: 400 });
  try {
    const building = (await buildings()).find(item => item.id === Number(id));
    if (!building) return new Response(null, { status: 404 });
    return Response.json(await roomsOf(building, query.has("ready")), { headers: { "Cache-Control": "public, max-age=300, s-maxage=600" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
