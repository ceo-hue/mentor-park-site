import { findMentor } from "@/content/mentors";
import { companyProfile } from "./company-access";
import { memberSession } from "./member";
import { getStore } from "./store";

/** 의뢰서에 미리 채울 연락처. 저장해 둔 값이 없는 칸은 빈칸이다 */
export type RequesterContact = { name: string; email: string; phone: string };

/**
 * 로그인한 본인의 이름 · 이메일 · 전화번호 (로그인 안 했으면 null).
 * 소속은 선택 동의가 필요한 항목이라 미리 채우지 않는다: 채워 두면 동의하지 않은 사람이 의뢰를 보낼 수 없다.
 */
export async function requesterContact(): Promise<RequesterContact | null> {
  try {
    const session = await memberSession();
    if (!session) return null;
    const { member, identity } = session;
    const email = session.email ?? "";
    if (member.role === "company") {
      const store = getStore();
      const saved = store && email ? await companyProfile(store, email) : null;
      return { name: saved?.person ?? "", email, phone: saved?.phone ?? "" };
    }
    if (member.role === "org") return { name: member.name, email, phone: "" };
    const mentor = identity.startsWith("mentor:") ? findMentor(identity.slice("mentor:".length)) : undefined;
    return { name: mentor?.name ?? "", email: mentor?.channel?.email || email, phone: mentor?.channel?.phone ?? "" };
  } catch (error) {
    // 채우지 못해도 의뢰서는 그대로 쓸 수 있어야 한다
    console.error(error);
    return null;
  }
}
