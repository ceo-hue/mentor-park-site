import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Classic from "@/app/classic/Classic";
import { oldPages, type OldPage } from "@/app/mentoring/site/old-pages";
import { Builder } from "@/app/pmf/idea/Builder";
import Idea from "@/app/pmf/idea/Idea";
import { MyPosts } from "@/app/pmf/MyPosts";
import { Shell } from "@/app/pmf/_ui/Shell";
import { orderedNeurons } from "@/app/support/brain";
import { indexCatalog } from "@/app/support/catalog";
import Fanfandaero from "@/app/support/fanfandaero/Fanfandaero";
import Investors from "@/app/support/investors/Investors";
import Kocca from "@/app/support/kocca/Kocca";
import Msit from "@/app/support/msit/Msit";
import Semas from "@/app/support/semas/Semas";
import SupportBrain from "@/app/support/SupportBrain";
import Universe from "@/app/support/Universe";
import Project from "@/app/universe/project-design/Project";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import World from "@/app/universe/World";
import { siteAdminAccess } from "@/lib/mentoring/auth";
import OrbitSite from "@/motion/orbit/OrbitSite";
import programs from "../../../../../../../public/support/programs.json";

/**
 * 이제 쓰지 않는 페이지 (/mentoring/site/old/이름). 사이트 관리의 '개발 페이지'에서 열고, 사이트 관리자만 볼 수 있다.
 * 로그인 쿠키가 /mentoring 아래에서만 읽혀 이 주소로 옮겼다. 예전 주소는 next.config.ts가 광장으로 보낸다.
 * 화면마다 틀이 달라서 멘토링의 밝은 틀을 쓰지 않는 (space) 묶음에 둔다.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ page: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const known = (id: string): id is OldPage => Object.hasOwn(oldPages, id);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [id] = (await params).page;
  return { title: `${known(id) ? oldPages[id].name : "개발 페이지"} | 사이트 관리`, robots: { index: false, follow: false } };
}

export default async function OldPageView({ params, searchParams }: Props) {
  if (!(await siteAdminAccess())) redirect("/mentoring/site");
  const [id, post, ...rest] = (await params).page;
  if (!known(id) || rest.length || (post && id !== "idea")) notFound();
  switch (id) {
    case "home": return <OrbitSite />;
    case "classic": return <Classic />;
    case "universe": return <Universe links={orderedNeurons(indexCatalog(programs)).map((node) => node.links)} />;
    case "support": return <><ScrollUnlock /><SupportBrain /></>;
    case "project": return <Project />;
    case "semas": return <Semas />;
    case "fanfandaero": return <Fanfandaero />;
    case "kocca": return <Kocca />;
    case "msit": return <Msit />;
    case "investors": return <><ScrollUnlock /><Investors /></>;
    case "idea": {
      if (post) return <Idea id={post} />;
      const { edit } = await searchParams;
      return (
        <Shell back={{ href: "/mentoring/site?tab=old", label: "개발 페이지" }}>
          <MyPosts />
          <Builder edit={typeof edit === "string" ? edit.slice(0, 20) : ""} />
        </Shell>
      );
    }
    default: return <World world={id} />;
  }
}
