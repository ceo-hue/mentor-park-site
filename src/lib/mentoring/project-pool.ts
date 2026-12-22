import { mentors } from "@/content/mentors";
import { mentorHidden, settingsOf, type SiteSettings } from "@/lib/site/overrides";
import { getStore, mentorsReady } from "./store";
import type { Expert } from "./project-match";

export function projectPool(settings:SiteSettings):Expert[] {
  return mentors.filter(m=>!mentorHidden(m.slug,settings))
    .map(({slug,name,photo,tags})=>({slug,name,photo,tags:[...tags]}));
}

export async function publicExperts(){
  const store=getStore();
  if(!store) return [];
  // 공개 여부를 확인할 수 없어도 의뢰는 받고 추천은 운영팀에 맡긴다.
  const [rows]=await Promise.all([store.listSiteOverrides().catch(()=>null), mentorsReady()]);
  return rows?projectPool(settingsOf(rows)):[];
}
