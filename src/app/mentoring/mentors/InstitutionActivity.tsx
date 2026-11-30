import type { InstitutionRecord, InstitutionRecords } from "@/content/mentor-profile";

type Activity = InstitutionRecord & { kind: "mentoring" | "lecture" };

function dateKey(date: string) {
  const match = date.match(/(\d{4})(?:\.(\d{2}))?/);
  return match ? Number(match[1]) * 100 + Number(match[2] ?? 0) : 0;
}

function ActivityGroup({ title, activities }: { title: string; activities: Activity[] }) {
  return (
    <div>
      <h4 className="text-2xl font-black text-planet-ink">{title}</h4>
      <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {activities.map((activity) => (
          <li key={`${activity.kind}-${activity.date}-${activity.org}-${activity.program}`} className="motion-surface p-4 [--surface-radius:0.9rem]">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-black leading-snug">
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${activity.kind === "mentoring" ? "bg-planet/10 text-planet-ink" : "bg-[#7454f0]/10 text-[#5b3fd6]"}`}>
                {activity.kind === "mentoring" ? "멘토링" : "강의"}
              </span>
              {activity.url ? (
                <a href={activity.url} target="_blank" rel="noopener noreferrer" className="underline decoration-ink/25 underline-offset-4 hover:decoration-ink">
                  {activity.org}
                </a>
              ) : (
                <span>{activity.org}</span>
              )}
            </p>
            <p className="mt-2 text-sm leading-snug text-mute">{activity.program}</p>
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-xs">
              <span className="font-semibold text-planet-ink">{activity.role}</span>
              <span className="font-mono text-mute">{activity.date}</span>
            </p>
          </li>
        ))}
      </ul>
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
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h3 id="institution-activity-heading" className="text-2xl font-black tracking-tight">기관 멘토링·강의</h3>
        <p className="text-sm font-semibold text-mute">멘토링 {records.mentoring.length}건 · 강의 {records.lecture.length}건</p>
      </div>
      {latest && <div className="mt-5"><ActivityGroup title={String(latest[0])} activities={ordered(latest[1])} /></div>}
      {older.length > 0 && (
        <details className="group mt-5">
          <summary className="w-fit cursor-pointer rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-bold transition-colors hover:border-planet-ink hover:text-planet-ink">
            <span className="group-open:hidden">이전 활동 펼치기</span>
            <span className="hidden group-open:inline">이전 활동 접기</span>
          </summary>
          <div className="mt-5 space-y-6">
            {older.map(([year, entries]) => <ActivityGroup key={year} title={String(year)} activities={ordered(entries)} />)}
          </div>
        </details>
      )}
      {undated.length > 0 && <div className="mt-6"><ActivityGroup title="온라인 강의" activities={undated} /></div>}
    </section>
  );
}
