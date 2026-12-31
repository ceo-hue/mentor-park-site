import { redirect } from "next/navigation";

/** 창업 공간은 광장의 지원사업 옆으로 옮겼다. 예전 주소도 그 자리로 간다 */
export default async function SpacesPage({ searchParams }: { searchParams: Promise<{ region?: string | string[] }> }) {
  const { region } = await searchParams;
  redirect("/?tab=support&group=spaces" + (typeof region === "string" && region ? "&region=" + encodeURIComponent(region.slice(0, 10)) : ""));
}
