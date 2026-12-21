import { mentors } from "@/content/mentors";
import type { ProjectMentor } from "@/lib/mentoring/config";

type Mentor = (typeof mentors)[number];
type CrewSource = { crew?: ProjectMentor[] | null; updated_at?: string; created_at: string };

/**
 * 관리 화면에서 쓰는 멘토 연락처 (밖에 보이지 않는다).
 * 1. 멘토의 '내 채널'에 적은 이메일 · 휴대폰 (비공개여도 쓴다)
 * 2. 등록 정보의 이메일 · 휴대폰. 운영 메일처럼 여러 멘토가 함께 쓰는 값은 그 사람 것이 아니므로 처음 쓴 멘토에게만 남긴다
 * 3. 다른 멘토링의 멘토진에 적어 둔 개인 이메일 · 전화 (최근 멘토링부터)
 */
export function mentorContacts(projects: CrewSource[]): Map<string, { email: string; phone: string }> {
  const owner = (pick: (m: Mentor) => string | undefined, m: Mentor) => {
    const v = pick(m) ?? "";
    return v && mentors.find((x) => pick(x) === v) === m ? v : "";
  };
  const shared = new Set(mentors.map((m) => m.email.toLowerCase()).filter((e, i, all) => all.indexOf(e) !== i));
  const recent = [...projects].sort((a, b) => (b.updated_at ?? b.created_at).localeCompare(a.updated_at ?? a.created_at)).flatMap((p) => p.crew ?? []);
  const typed = (name: string, field: "email" | "phone") => recent.find((c) => c.name.trim() === name && c[field] && !(field === "email" && shared.has(String(c.email).toLowerCase())))?.[field] ?? "";
  return new Map(
    mentors.map((m) => [
      m.slug,
      {
        email: m.channel?.email?.trim() || owner((x) => x.email, m) || typed(m.name, "email"),
        phone: m.channel?.phone?.trim() || owner((x) => x.phone, m) || typed(m.name, "phone"),
      },
    ]),
  );
}
