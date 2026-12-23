import { Saturn } from "@/components/ui/toggles/Marks";
import type { InstitutionRecord, InstitutionRecords } from "@/content/mentor-profile";
import { Num, Pill, SectionLabel, T } from "../ui";
import { FoldList } from "./FoldList";

type Activity = InstitutionRecord & { kind: "mentoring" | "lecture" };

function dateKey(date: string) {
  const match = date.match(/(\d{4})(?:\.(\d{2}))?/);
  return match ? Number(match[1]) * 100 + Number(match[2] ?? 0) : 0;
}

function ActivityGroup({ title, activities }: { title: string; activities: Activity[] }) {
  return (
    <div>
      {/* 연도·묶음 이름도 섹션 제목처럼 카드 안 글자 첫 줄에 맞춰 들인다 */}
      <h4 className="px-4"><Num className="text-planet-ink">{title}</Num></h4>
      <FoldList name={`${title} 활동`} count={activities.length}>
      <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {activities.map((activity) => (
          <li key={`${activity.kind}-${activity.date}-${activity.org}-${activity.program}`} className="motion-surface p-4 [--surface-radius:0.9rem]">
            <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${T.strong}`}>
              <Pill tone={activity.kind === "mentoring" ? "blue" : "violet"}>{activity.kind === "mentoring" ? "멘토링" : "강의"}</Pill>
              {activity.url ? (
                <a href={activity.url} target="_blank" rel="noopener noreferrer" className="underline decoration-ink/25 underline-offset-4 hover:decoration-ink">
                  {activity.org}
                </a>
              ) : (
                <span>{activity.org}</span>
              )}
            </p>
            <p className={`mt-2 ${T.small} text-mute`}>{activity.program}</p>
            <p className={`mt-2 flex flex-wrap items-baseline gap-x-2 ${T.caption}`}>
              <span className="text-ink">{activity.role}</span>
              <span className="text-mute">{activity.date}</span>
            </p>
          </li>
        ))}
      </ul>
      </FoldList>
    </div>
  );
}

export function InstitutionActivity({ records }: { records: InstitutionRecords }) {
  const activities: Activity[] = [
    ...records.mentoring.map((record) => ({ ...record, kind: "mentoring" as const })),
    ...records.lecture.map((record) => ({ ...record, kind: "lecture" as const })),
  ];
  const byYear = new Map<number, Activity[]>();
  const undated: Activity[] = [];
  for (const activity of activities) {
    if (activity.year === null) {
      undated.push(activity);
    } else {
      const entries = byYear.get(activity.year) ?? [];
      entries.push(activity);
      byYear.set(activity.year, entries);
    }
  }
  const [latest, ...older] = [...byYear.entries()].sort(([a], [b]) => b - a);
  const ordered = (entries: Activity[]) => entries.sort((a, b) => dateKey(b.date) - dateKey(a.date));

  return (
    <section id="institution-activity" aria-labelledby="institution-activity-heading" className="mt-10 scroll-mt-24">
      <SectionLabel
        id="institution-activity-heading"
        en="ACTIVITY"
        ko="기관 멘토링·강의"
        enOnly
        inset
        aside={
          <p className="flex gap-1.5">
            <Pill tone="blue">멘토링 {records.mentoring.length}건</Pill>
            <Pill tone="violet">강의 {records.lecture.length}건</Pill>
          </p>
        }
      />
      {latest && <div className="mt-5"><ActivityGroup title={String(latest[0])} activities={ordered(latest[1])} /></div>}
      {older.length > 0 && (
        <details className="group mt-5">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden rounded-full border border-ink/15 bg-white px-4 py-2 text-[15px] font-bold transition-colors hover:border-planet-ink hover:text-planet-ink">
            <span className="group-open:hidden">이전 활동 펼치기</span>
            <span className="hidden group-open:inline">이전 활동 접기</span>
            <Saturn size={22} />
          </summary>
          <div className="mt-5 space-y-6">
            {older.map(([year, entries]) => <ActivityGroup key={year} title={String(year)} activities={ordered(entries)} />)}
          </div>
        </details>
      )}
      {undated.length > 0 && <div className="mt-6"><ActivityGroup title="ONLINE" activities={undated} /></div>}
    </section>
  );
}
