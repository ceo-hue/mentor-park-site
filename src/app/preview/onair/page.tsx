import { notFound } from "next/navigation";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { mentors } from "@/content/mentors";
import Plaza from "./Plaza";
import s from "@/app/onair/plaza.module.css";

export const metadata = { title: "온에어광장 · 디자인 시안", robots: { index: false, follow: false } };

export default async function Preview({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  if ((await searchParams).view === "mobile") {
    return <div className={s.stage}><iframe title="온에어광장 모바일 시안" src="/preview/onair" /></div>;
  }
  const crew = mentors.slice(0, 4).map(({ name, title, photo, tags, slug }) => ({ name, title, photo, tags, slug }));
  return <><ScrollUnlock /><Plaza crew={crew} /></>;
}
