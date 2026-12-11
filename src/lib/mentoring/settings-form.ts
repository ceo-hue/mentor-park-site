import { isMeetingMode, MAX_GROUP_CAPACITY, MEETING_MODES, SESSION_NOTE_MAX, type ProjectGroup, type SessionPlan } from "./config";

/**
 * 프로젝트 설정 폼 읽기 (서버 액션이 쓴다, 순수 함수라 테스트한다).
 * 회차 칸: title_N · mode_N · from_N · until_N · place_N · note_N · kind_N(one_on_one|group) · gtype_N(team|slot)
 * 그룹 칸 (줄마다 같은 순서): gid · gname · gcap · gdate · gstart · gend · gmode · gplace · gnote · ground, 담당 멘토는 gmentors_<gid>
 */

type Form = Pick<FormData, "get" | "getAll">;
const text = (f: Form, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const list = (f: Form, k: string, max: number) => f.getAll(k).map((v) => String(v).trim().slice(0, max));
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID = /^[a-z0-9]{3,16}$/;

/** 회차 계획. 1:1 회차는 내용이 있을 때만 남기고 (비우면 계획 없이 신청), 그룹 회차는 내용이 없어도 남긴다 */
export function readPlan(form: Form, sessions: number): { plan: SessionPlan[]; error?: undefined } | { error: string } {
  const plan: SessionPlan[] = [];
  for (let no = 1; no <= sessions; no++) {
    const title = text(form, `title_${no}`, 120);
    const group = form.get(`kind_${no}`) === "group";
    // "대면" · "비대면" 또는 "both_대면"(대면 기본, 비대면도 가능) 같은 두 방식
    const raw = String(form.get(`mode_${no}`) ?? "in_person");
    const both = raw.startsWith("both_");
    const mode = both ? raw.slice(5) : raw;
    const from = text(form, `from_${no}`, 10);
    const until = text(form, `until_${no}`, 10);
    const place = text(form, `place_${no}`, 120);
    const note = String(form.get(`note_${no}`) ?? "").replace(/\r\n/g, "\n").trim().slice(0, SESSION_NOTE_MAX);
    if (!title && !group) continue;
    if (!isMeetingMode(mode)) return { error: `${no}회차 방식을 골라 주세요.` };
    if ((from && !DATE.test(from)) || (until && !DATE.test(until))) return { error: `${no}회차 기간을 다시 확인해 주세요.` };
    if (from && until && from > until) return { error: `${no}회차 시작일이 끝나는 날보다 늦습니다.` };
    const inPerson = both || mode === "in_person";
    plan.push({
      no,
      title,
      mode,
      ...(both && !group ? { modes: [...MEETING_MODES] } : {}),
      ...(from ? { from } : {}),
      ...(until ? { until } : {}),
      ...(place && inPerson && !group ? { place } : {}),
      ...(note ? { note } : {}),
      ...(group ? { kind: "group" as const, group_type: form.get(`gtype_${no}`) === "slot" ? ("slot" as const) : ("team" as const) } : {}),
    });
  }
  return { plan };
}

/** 팀·시간대 그룹 목록. crew = 프로젝트 멘토진 id (그 밖의 담당 멘토는 버린다), newId = 새 그룹 번호 */
export function readGroups(form: Form, opts: { sessions: number; crew: Set<string>; newId: () => string }): { groups: ProjectGroup[]; error?: undefined } | { error: string } {
  const ids = list(form, "gid", 20);
  const names = list(form, "gname", 30);
  const caps = list(form, "gcap", 5);
  const dates = list(form, "gdate", 10);
  const starts = list(form, "gstart", 5);
  const ends = list(form, "gend", 5);
  const modes = list(form, "gmode", 10);
  const places = list(form, "gplace", 300);
  const rounds = list(form, "ground", 3);
  const notes = form.getAll("gnote").map((v) => String(v).replace(/\r\n/g, "\n").trim().slice(0, 500));
  const groups: ProjectGroup[] = [];
  for (let i = 0; i < ids.length; i++) {
    const round = Number(rounds[i]);
    const inRound = Number.isInteger(round) && round >= 1 && round <= opts.sessions;
    const where = inRound ? `${round}회차 ` : "";
    const label = names[i] || `${where}${i + 1}번째 그룹`;
    if (!names[i]) return { error: `${where}${inRound ? "시간대 그룹" : "팀"} 중 이름이 빈 칸이 있습니다. 이름을 입력해 주세요.` };
    const capacity = Number(caps[i]);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_GROUP_CAPACITY) return { error: `${label} 정원을 1~${MAX_GROUP_CAPACITY}명으로 정해 주세요.` };
    if (dates[i] && !DATE.test(dates[i])) return { error: `${label} 날짜를 다시 확인해 주세요.` };
    if ((starts[i] && !TIME.test(starts[i])) || (ends[i] && !TIME.test(ends[i]))) return { error: `${label} 시간을 다시 확인해 주세요.` };
    if (starts[i] && ends[i] && starts[i] >= ends[i]) return { error: `${label} 끝나는 시간이 시작 시간보다 빠릅니다.` };
    const id = ID.test(ids[i]) && !groups.some((g) => g.id === ids[i]) ? ids[i] : opts.newId();
    const mentors = list(form, `gmentors_${ids[i]}`, 20).filter((m, k, all) => opts.crew.has(m) && all.indexOf(m) === k);
    const mode = modes[i];
    groups.push({
      id,
      name: names[i],
      capacity,
      mentors,
      ...(dates[i] ? { date: dates[i] } : {}),
      ...(starts[i] ? { start: starts[i] } : {}),
      ...(ends[i] ? { end: ends[i] } : {}),
      ...(isMeetingMode(mode) ? { mode } : {}),
      ...(places[i] ? { place: places[i] } : {}),
      ...(notes[i] ? { note: notes[i] } : {}),
      ...(inRound ? { round } : {}),
    });
  }
  return { groups };
}
