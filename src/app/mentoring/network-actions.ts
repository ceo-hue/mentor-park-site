"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { canManageMentor, managementAccess } from "@/lib/mentoring/auth";
import { getStore, missingTable } from "@/lib/mentoring/store";
import { forgetNetwork, keyOfPersonId, loadNetwork, personId } from "@/lib/mentoring/network-data";
import { historyOf, kindOfNode, mentorKey, mentorsWhoKnow, peopleOfMentor, type History, type Network } from "@/lib/mentoring/network";
import type { NetOption } from "./NetworkLinkForm";

export type NetworkActionResult = { ok?: boolean; error?: string; message?: string };

const DENIED = { error: "권한이 없습니다. 다시 로그인해 주세요." };
const NO_TABLE = { error: "연결 기록 표가 아직 없습니다. 운영자가 supabase/mentor_network.sql을 실행해야 합니다." };
const FAILED = { error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." };

/** 화면에서 고른 값 → 노드 key. 사람은 짧은 번호(p:…), 멘토는 mentor:<slug> */
function resolve(net: Network, value: string) {
  if (value.startsWith("p:")) return keyOfPersonId(net, value.slice(2));
  return value.startsWith("mentor:") && net.nodes.has(value) ? value : null;
}

/**
 * 소개 기록 더하기. 운영자는 누구든, 멘토는 자기 자신 또는 자기가 만난 사람이 한쪽 끝에 있어야 한다
 * (만나지 않은 사람끼리의 소개는 운영자만 적는다)
 */
export async function addNetworkLink(input: { a: string; b: string; via: string; viaName: string; note: string }): Promise<NetworkActionResult> {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return DENIED;
  const net = await loadNetwork(store, true);
  const a = resolve(net, String(input.a ?? ""));
  const b = resolve(net, String(input.b ?? ""));
  if (!a || !b) return { error: "연결할 두 사람을 골라 주세요." };
  if (a === b) return { error: "서로 다른 두 사람을 골라 주세요." };
  const viaPick = input.via ? resolve(net, String(input.via)) : null;
  const via = (viaPick ?? String(input.viaName ?? "").trim()).slice(0, 80);
  const note = String(input.note ?? "").trim().slice(0, 500);
  if (access.role !== "admin") {
    const me = mentorKey(access.mentor.slug);
    const mine = peopleOfMentor(net, access.mentor.slug);
    const ok = (k: string) => k === me || mine.has(k) || kindOfNode(k) === "mentor";
    if (!ok(a) || !ok(b) || (a !== me && b !== me && !mine.has(a) && !mine.has(b))) return { error: "내가 만난 사람의 연결만 적을 수 있습니다." };
  }
  try {
    await store.saveNetworkLink({ id: randomUUID(), a, b, via, note, by: access.role === "admin" ? (access.self?.slug ?? "admin") : access.mentor.slug });
  } catch (e) {
    if (missingTable(e)) return NO_TABLE;
    console.error("[network link]", e);
    return FAILED;
  }
  forgetNetwork();
  revalidatePath("/mentoring/site");
  revalidatePath("/mentoring/admin");
  return { ok: true, message: "소개 기록을 남겼습니다." };
}

/** 소개 기록 지우기: 운영자는 모두, 멘토는 자기가 적은 것만 */
export async function deleteNetworkLink(id: string): Promise<NetworkActionResult> {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return DENIED;
  try {
    if (access.role !== "admin") {
      const link = (await store.listNetworkLinks()).find((l) => l.id === id);
      if (!link || link.by !== access.mentor.slug) return { error: "내가 적은 소개 기록만 지울 수 있습니다." };
    }
    await store.deleteNetworkLink(String(id));
  } catch (e) {
    if (missingTable(e)) return NO_TABLE;
    console.error("[network link delete]", e);
    return FAILED;
  }
  forgetNetwork();
  revalidatePath("/mentoring/site");
  revalidatePath("/mentoring/admin");
  return { ok: true, message: "지웠습니다." };
}

/**
 * 멘토 고객관리에서 한 사람의 연결 기록. 그 멘토가 만난 사람만, 그리고 그 멘토가 만난 사람끼리의 연결만 보인다
 * (멘토 · 프로그램 이름은 공개 정보라 그대로 보인다)
 */
export async function mentorNetworkView(mentor: string, email: string): Promise<{ error?: string; history?: History; knownBy?: string[]; from?: string; options?: NetOption[] }> {
  const store = getStore();
  if (!store || !(await canManageMentor(mentor))) return DENIED;
  const key = String(email ?? "").trim().toLowerCase();
  try {
    const net = await loadNetwork(store);
    const mine = peopleOfMentor(net, mentor);
    if (!mine.has(key)) return { error: "아직 온에어플래닛 연결 기록이 없습니다." };
    const me = mentorKey(mentor);
    // 다른 멘토가 고객관리에 적은 '만난 곳'은 보이지 않는다 (소개 메모는 보인다)
    const history = historyOf(net, key, (k) => mine.has(k), (t) => t.kind !== "contact" || t.a === me || t.b === me);
    if (!history) return { error: "아직 온에어플래닛 연결 기록이 없습니다." };
    const options: NetOption[] = [
      ...[...net.nodes.values()].filter((n) => n.kind === "mentor").map((n) => ({ value: n.key, label: n.name, group: "멘토" as const })),
      ...[...mine].map((k) => net.nodes.get(k)).filter((n) => n !== undefined).map((n) => ({ value: `p:${personId(n.key)}`, label: n.sub ? `${n.name} · ${n.sub}` : n.name, group: "사람" as const })),
    ];
    return { history, knownBy: mentorsWhoKnow(net, key), from: `p:${personId(key)}`, options };
  } catch (e) {
    console.error("[network view]", e);
    return { error: "연결 기록을 읽지 못했습니다. 잠시 뒤 다시 해 주세요." };
  }
}
