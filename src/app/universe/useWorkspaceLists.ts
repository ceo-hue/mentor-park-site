import { useEffect, useState } from "react";
import type { PersonalTab } from "@/components/member/useMember";
import type { WorkspaceItem } from "../mentoring/me/plaza/workspace";
import { watchCollections } from "../onair/collections";

export type Lists = Record<Exclude<PersonalTab, "projects">, WorkspaceItem[]>;

/** 관심 · 내 일정 · 내 활동 목록 (내 워크스페이스 창과 유리판이 함께 쓴다). poll: 열려 있는 동안 1분마다 새로 읽는다. version이 바뀌면 다시 읽는다 */
export function useWorkspaceLists(enabled: boolean, poll = true, version = "") {
  const [lists, setLists] = useState<Lists>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let request: AbortController | undefined;
    async function load(controller: AbortController) {
      const result = await fetch("/mentoring/me/plaza?details=1", { cache: "no-store", signal: controller.signal });
      if (!result.ok) throw Error();
      const data = await result.json();
      if (controller.signal.aborted) return;
      if (!data.member) {
        setLists(undefined);
        setError("로그인 후 다시 확인해 주세요.");
        return;
      }
      if (!Array.isArray(data.details?.saved) || !Array.isArray(data.details?.calendar)) throw Error();
      setLists({ ...data.details, history: data.details.history ?? [] });
      setError("");
    }
    function refresh() {
      if (document.hidden) return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      load(controller).catch(() => {
        if (controller.signal.aborted) return;
        setLists(undefined);
        setError("목록을 불러오지 못했습니다.");
      });
    }
    refresh();
    const stop = watchCollections(refresh, poll);
    return () => { stop(); request?.abort(); };
  }, [attempt, enabled, poll, version]);

  return { lists, error, retry: () => { setError(""); setAttempt(n => n + 1); } };
}
