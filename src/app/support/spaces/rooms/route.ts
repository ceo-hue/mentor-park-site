import { buildings, centerRooms } from "@/lib/support/spaces";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("building");
  if (!id || !/^\d{1,9}$/.test(id)) return new Response(null, { status: 400 });
  try {
    const building = (await buildings()).find(item => item.id === Number(id));
    if (!building) return new Response(null, { status: 404 });
    const rooms = await centerRooms(building.centerId, building.name);
    return Response.json(rooms.filter(room => room.buildingId === building.id), {
      headers: { "Cache-Control": "public, max-age=300, s-maxage=600" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
