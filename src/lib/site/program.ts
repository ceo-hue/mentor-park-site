import { teamKey, type Project, type ProjectManager } from "@/lib/mentoring/config";
import type { ProgramReporter } from "./overrides";

/**
 * 프로그램 보고 담당자를 그 프로그램 멘토링의 담당자 칸에 맞춘다 (멘토링 보고서 링크를 쓰려고).
 * 프로그램 초대로 들어간 담당자(program이 이 프로그램)만 넣고 빼고 고친다. 멘토가 직접 넣은 담당자는 그대로 둔다.
 * 바뀐 것이 없으면 null.
 */
export function programManagers(project: Pick<Project, "id" | "managers">, slug: string, linked: boolean, reporters: readonly ProgramReporter[], newKey: () => string): ProjectManager[] | null {
  const before = project.managers ?? [];
  const reporterOf = (email: string) => reporters.find((r) => teamKey(r.email) === teamKey(email));
  const kept = before
    .filter((m) => m.program !== slug || (linked && reporterOf(m.email)))
    .map((m) => {
      if (m.program !== slug) return m;
      const r = reporterOf(m.email)!;
      const next: ProjectManager = { name: r.name, email: m.email, key: m.key, program: slug };
      if (r.org) next.org = r.org;
      if (r.title) next.title = r.title;
      return next;
    });
  const add: ProjectManager[] = linked
    ? reporters
        .filter((r) => !kept.some((m) => teamKey(m.email) === teamKey(r.email)))
        .map((r) => ({ name: r.name, email: r.email, ...(r.org ? { org: r.org } : {}), ...(r.title ? { title: r.title } : {}), key: newKey(), program: slug }))
    : [];
  const next = [...kept, ...add];
  return JSON.stringify(next) === JSON.stringify(before) ? null : next;
}
