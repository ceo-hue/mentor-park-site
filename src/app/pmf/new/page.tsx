import type { Metadata } from "next";
import { Shell } from "../_ui/Shell";
import { Builder } from "./Builder";

export const metadata: Metadata = { title: "아이디어 올리기 | PMF 쇼룸", robots: { index: false, follow: false } };

export default async function NewIdea({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const edit = (await searchParams).edit;
  return (
    <Shell back={{ href: "/onair?tab=pmf", label: "PMF 참여" }}>
      <Builder edit={typeof edit === "string" ? edit.slice(0, 20) : ""} />
    </Shell>
  );
}
